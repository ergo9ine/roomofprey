// Consolidated unit suite (4 source files): tests/unit/rop5/rop5-core-fast-p1.test.js
import { describe as __suiteDescribe } from 'node:test';
import { rop5UiSoundFromTable } from '../../../src/packs/rop5/core/audio.js';
import { handleRoP5EscapeKey } from '../../../src/packs/rop5/host/input-bridge.js';
import { createRoP5PlayLoop, rop5DecodeScript, rop5DialFormGeometry, rop5RouterForms } from '../../../src/packs/rop5/host/boot.js';
import { cancelRoP5DialLock, createRoP5DialLock, moveRoP5DialLock, pressRoP5DialLock, releaseRoP5DialLock, ROP5_DIAL_STATE, roP5DialAngleFromNumber, roP5DialDigits, roP5DialNumberFromAngle, roP5DialPlan, roP5DialSurface, rotateRoP5DialLock, stepRoP5DialLock } from '../../../src/packs/rop5/core/minigames/dial.js';
import { cancelRoP5Jigsow, createRoP5Jigsow, moveRoP5Jigsow, planRoP5Jigsow, pressRoP5Jigsow, releaseRoP5Jigsow, ROP5_JIGSOW_FORM, ROP5_JIGSOW_SNAP, ROP5_JIGSOW_SOUNDS, ROP5_JIGSOW_STATE, roP5JigsowFormGeometry, roP5JigsowPieceBox, roP5JigsowRow, roP5JigsowTargetBox, stepRoP5Jigsow, takeRoP5JigsowSounds } from '../../../src/packs/rop5/core/minigames/jigsaw.js';
import { createRoP5Minigame, handleRoP5MinigameInput } from '../../../src/packs/rop5/core/minigames/minigame.js';
import { ROP5_OPCODES } from '../../../src/packs/rop5/core/opcodes.js';
import { parseRoP5Tables } from '../../../src/packs/rop5/core/tables.js';
import { createRoP5Session } from '../../../src/packs/rop5/core/vm.js';
import { paintRoP5Scene } from '../../../src/packs/rop5/render/scene.js';
import { describeRoP5NextCut, freshRoP5Anim } from '../../../src/packs/rop5/core/sprite-anim.js';
import { parseRoP5SpriteSet } from '../../../src/packs/rop5/render/sprite.js';
import { createRoP5ExtraPop, ROP5_EXTRAPOP } from '../../../src/packs/rop5/ui/extra-unlock-popup.js';
import { parseRoP5Form } from '../../../src/packs/rop5/ui/forms.js';
import { ROP5_HUD_FORM_ID, ROP5_HUD_MENUBUT, rop5HudControlGate, rop5HudControlRect, rop5HudControlVerdict, roP5HudFormOps, rop5HudHitTest, roP5HudLayout, roP5HudMenuButFx, roP5HudMenuButGate, roP5HudMenuButRect, roP5HudMenuButVerdict, rop5HudTouchStep, roP5HudTouchType, rop5HudUnreadVariant } from '../../../src/packs/rop5/ui/hud.js';
import { createRoP5FormRouter } from '../../../src/packs/rop5/ui/router.js';
import { decompressLzmaAlone } from '../../../src/platform/primitives/lzma.js';
import { mgU16, mgU32, minigameHost, readMinigameBytes } from '../../helpers/rop5-minigame-host.js';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test, { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

// --- tests/rop5-extrapop.test.js ---
await __suiteDescribe("rop5-extrapop", async () => {
const ROOT = fileURLToPath(new URL('..', __TESTS_URL));

test('[p5-S07] P5-C52 set 295 action ticks match 1_295.bin NextCut counts', () => {
  const bytes = new Uint8Array(
    fs.readFileSync(path.join(ROOT, 'public/assets5/blobs/sprite.png/1_295.bin')),
  );
  const parsed = parseRoP5SpriteSet(bytes, 295);
  assert.equal(parsed.spriteDatas.length, 9);
  const counts = parsed.spriteDatas.map((data, a) => {
    let anim = freshRoP5Anim(a);
    let n = 0;
    for (;;) {
      const step = describeRoP5NextCut(data, anim);
      n += 1;
      anim = step.state;
      if (step.ended) return n;
    }
  });
  assert.deepEqual(counts, [...ROP5_EXTRAPOP.actionTicks]);
  assert.deepEqual(counts, [1, 22, 10, 1, 22, 10, 2, 22, 10]);
});

test('[p5-S07] P5-C52 extra popup timing, drawn cuts, net legs, queue, and reset', () => {
  for (const kind of [1, 2, 3]) {
    const base = 3 * (kind - 1);
    let cbCount = 0;
    const ep = createRoP5ExtraPop();
    assert.equal(ep.add(kind, 51, () => { cbCount += 1; }), true);
    assert.equal(ep.holdsCallback(), true);
    const states = [];
    const drawn = [];
    for (let step = 1; step <= 53; step += 1) {
      ep.step();
      states.push(ep.snapshot()?.state ?? null);
      drawn.push(ep.drawn());
      if (step < 52) assert.equal(cbCount, 0, `kind ${kind} step ${step}`);
      if (step === 52) assert.equal(cbCount, 1, `kind ${kind} callback fires on step 52`);
    }
    assert.deepEqual(states.slice(0, 21), new Array(21).fill(1));
    assert.deepEqual(states.slice(21, 41), new Array(20).fill(2));
    assert.deepEqual(states.slice(41, 51), new Array(10).fill(4));
    assert.equal(states[51], null);
    assert.equal(states[52], null);
    assert.equal(ep.holdsCallback(), false);
    // DrawExtraPopSpr @0x10b264 anchors at (0, 320); titles resolve per queue entry.
    assert.deepEqual(drawn[0], { set: 295, action: base + 1, cut: 0, state: 1, kind, idx: 51, title: null, x: 0, y: 320 });
    assert.deepEqual(drawn[21], { set: 295, action: base + 1, cut: 21, state: 1, kind, idx: 51, title: null, x: 0, y: 320 });
    assert.deepEqual(drawn[22], { set: 295, action: base, cut: 0, state: 2, kind, idx: 51, title: null, x: 0, y: 320 });
    assert.deepEqual(drawn[41], { set: 295, action: base, cut: kind === 3 ? 1 : 0, state: 2, kind, idx: 51, title: null, x: 0, y: 320 });
    assert.deepEqual(drawn[42], { set: 295, action: base + 2, cut: 0, state: 4, kind, idx: 51, title: null, x: 0, y: 320 });
    assert.deepEqual(drawn[51], { set: 295, action: base + 2, cut: 9, state: 4, kind, idx: 51, title: null, x: 0, y: 320 });
    assert.equal(drawn[52], null);
  }

  // Invalid kinds and netGuard != 0
  const guarded = createRoP5ExtraPop({ netGuard: () => 1 });
  assert.equal(guarded.add(2, 51), false);
  const badKind = createRoP5ExtraPop();
  assert.equal(badKind.add(0, 51), false);
  assert.equal(badKind.add(4, 51), false);

  // Net leg: kind 2 idx 51 -> 0x42 + onExtraSet(2, 51) on step 42
  {
    const nets = [];
    const extras = [];
    const ep = createRoP5ExtraPop({
      onNet: (req, front) => nets.push([stepAt, req, front.kind, front.idx]),
      onExtraSet: (k, i) => extras.push([stepAt, k, i]),
    });
    let stepAt = 0;
    ep.add(2, 51);
    for (stepAt = 1; stepAt <= 52; stepAt += 1) ep.step();
    assert.deepEqual(nets, [[42, 0x42, 2, 51]]);
    assert.deepEqual(extras, [[42, 2, 51]]);
  }

  // Net leg: kind 1 idx 33 -> 0x42 then 0x40 on step 42, no onExtraSet
  {
    const nets = [];
    const extras = [];
    const ep = createRoP5ExtraPop({
      onNet: (req, front) => nets.push([stepAt, req, front.kind, front.idx]),
      onExtraSet: (k, i) => extras.push([stepAt, k, i]),
    });
    let stepAt = 0;
    ep.add(1, 33);
    for (stepAt = 1; stepAt <= 52; stepAt += 1) ep.step();
    assert.deepEqual(nets, [[42, 0x42, 1, 33], [42, 0x40, 1, 33]]);
    assert.deepEqual(extras, []);
  }

  // Queue: two popups with callbacks A then B -> only B is called on step 104
  {
    const called = [];
    const ep = createRoP5ExtraPop();
    ep.add(1, 33, () => called.push('A'));
    ep.add(2, 51, () => called.push('B'));
    for (let step = 1; step <= 104; step += 1) {
      ep.step();
      if (step < 104) assert.deepEqual(called, []);
    }
    assert.deepEqual(called, ['B']);
    assert.equal(ep.snapshot(), null);
  }

  // reset() drops the queue without calling the callback
  {
    let called = 0;
    const ep = createRoP5ExtraPop();
    ep.add(2, 51, () => { called += 1; });
    ep.step();
    assert.notEqual(ep.snapshot(), null);
    ep.reset();
    assert.equal(ep.snapshot(), null);
    assert.equal(ep.holdsCallback(), false);
    assert.equal(ep.drawn(), null);
    assert.equal(called, 0);
  }
});
});

// --- tests/rop5-hud.test.js ---
await __suiteDescribe("rop5-hud", async () => {
const HERE = path.dirname(fileURLToPath(__TESTS_URL));
const ROOT = path.join(HERE, '..');

test('[p5-S12] MenuBut is the shipped gameui reg 86 (0x4001, 100x100 at the origin)', () => {
  const bytes = new Uint8Array(fs.readFileSync(path.join(ROOT, 'public', 'assets5', 'blobs', 'gameui.png', '1_0.bin')));
  const form = parseRoP5Form(bytes);
  const el = form.regOrder[ROP5_HUD_MENUBUT.reg];
  assert.equal(el.offset, ROP5_HUD_MENUBUT.blobOffset);
  assert.equal(el.idWord & 0xffff, ROP5_HUD_MENUBUT.idWord);
  assert.deepEqual({ x: el.x, y: el.y, w: el.w, h: el.h }, { x: 0, y: 0, w: 100, h: 100 });
  assert.deepEqual(ROP5_HUD_MENUBUT.rect, { x: 0, y: 0, w: 100, h: 100 });
  assert.equal(ROP5_HUD_FORM_ID, 1);
  assert.equal(ROP5_HUD_MENUBUT.handler, 0x14b778);
  assert.equal(ROP5_HUD_MENUBUT.sound, 0x11);
  const art = ROP5_HUD_MENUBUT.art;
  assert.deepEqual([art.rest.reg, art.appear.reg, art.closeOther.reg, art.closeMenu.reg, art.pressed.reg], [49, 50, 51, 52, 53]);
  assert.deepEqual([art.rest.dataIdx, art.appear.dataIdx, art.closeOther.dataIdx, art.closeMenu.dataIdx, art.pressed.dataIdx], [0, 1, 2, 4, 3]);
});

test('[p5-S12] touch types match CheckAreaTouchTypeState @0x1a067e', () => {
  assert.equal(roP5HudTouchType('press', true), 1);
  assert.equal(roP5HudTouchType('press', false), 1);
  assert.equal(roP5HudTouchType('moved', true), 1);
  assert.equal(roP5HudTouchType('moved', false), 2);
  assert.equal(roP5HudTouchType('release', true), 3);
  assert.equal(roP5HudTouchType('release', false), 4);
  assert.equal(roP5HudTouchType('cancelled', true), 0);
});

test('[p5-S12] the MenuBut gates fire in native order', () => {
  const base = { guestFlag: 0, tutoAvailable: 1, closeMode: -1, art: 'rest' };
  assert.equal(roP5HudMenuButGate(base), null);
  assert.equal(roP5HudMenuButGate({ ...base, guestFlag: 1 }), 'guest-flag @0x14b786');
  assert.equal(roP5HudMenuButGate({ ...base, tutoAvailable: 0 }), 'tutorial @0x14b792');
  assert.equal(roP5HudMenuButGate({ ...base, closeMode: 0 }), 'close-mode @0x14b79a');
  assert.equal(roP5HudMenuButGate({ ...base, art: 'appear' }), 'appear-shown @0x14b7a2');
  assert.equal(roP5HudMenuButGate({ ...base, art: 'closeMenu' }), 'close-menu-shown @0x14b7ac');
  assert.equal(roP5HudMenuButGate({ ...base, art: 'closeOther' }), 'close-other-shown @0x14b7b6');
  assert.equal(roP5HudMenuButGate({ ...base, art: 'pressed' }), null);
});

test('[p5-S12] verdicts: type 3 closes, 1 presses, 2/4 return to rest', () => {
  assert.deepEqual(roP5HudMenuButVerdict(3), { type: 3, art: 'closeMenu', closeThisForm: 0, sound: 0x11, consumed: true });
  assert.deepEqual(roP5HudMenuButVerdict(1), { type: 1, art: 'pressed', closeThisForm: null, sound: null, consumed: true });
  assert.deepEqual(roP5HudMenuButVerdict(2), { type: 2, art: 'rest', closeThisForm: null, sound: null, consumed: true });
  assert.deepEqual(roP5HudMenuButVerdict(4), { type: 4, art: 'rest', closeThisForm: null, sound: null, consumed: true });
  assert.deepEqual(roP5HudMenuButVerdict(0), { type: 0, art: null, closeThisForm: null, sound: null, consumed: true });
  assert.deepEqual(roP5HudMenuButFx('pressed'), {
    kind: 'sprite', stage: 'uiOverlay', role: 'hud-menubut', x: 851, y: 0,
    sprite: { setNo: 231, dataIdx: 3, cutIdx: 0 },
    clip: { x: 851, y: 0, w: 109, h: 110 },
  });
});

test('[p5-P4] Form-1 HUD anchors MenuBut top-right and builds full Form-1 sprite ops', () => {
  const bytes = new Uint8Array(fs.readFileSync(path.join(ROOT, 'public', 'assets5', 'blobs', 'gameui.png', '1_0.bin')));
  const form = parseRoP5Form(bytes);
  assert.deepEqual(roP5HudMenuButRect({ width: 960, height: 640 }, form), { x: 860, y: 0, w: 100, h: 100 });
  assert.deepEqual(roP5HudMenuButRect({ width: 800, height: 640 }, form), { x: 700, y: 0, w: 100, h: 100 });
  const layout = roP5HudLayout(form, { width: 960, height: 640 });
  assert.deepEqual(layout.menuArt, { x: 851, y: 0, w: 109, h: 110 });
  assert.deepEqual(layout.passPanel, { x: 0, y: 0, w: 249, h: 123 });
  const ops = roP5HudFormOps({
    form,
    surface: { width: 960, height: 640 },
    menuArt: 'rest',
    itemActive: true,
    backVisible: true,
    observeVisible: true,
    talkVisible: true,
    unreadCount: 1,
  });
  // Wave 2: the unread badge count digit rides right after its oval.
  assert.deepEqual(ops.map((o) => o.role), [
    'hud-pass', 'hud-item', 'hud-menubut', 'hud-unread', 'hud-unread-count', 'hud-back', 'hud-observe', 'hud-talk',
  ]);
  assert.equal(ops.find((o) => o.role === 'hud-menubut').x, 851);
});

test('PG-15/16: Form-1 HUD non-MenuBut buttons gate/hit-test/verdict and profile route uses form 66', async () => {
  const bytes = new Uint8Array(fs.readFileSync(path.join(ROOT, 'public', 'assets5', 'blobs', 'gameui.png', '1_0.bin')));
  const form = parseRoP5Form(bytes);
  const surface = { width: 960, height: 640 };
  const centerOf = (ctrl) => {
    const r = rop5HudControlRect(ctrl, surface, form);
    return [r.x + (r.w >> 1), r.y + (r.h >> 1)];
  };

  assert.equal(rop5HudControlGate('itemBut', { itemActive: false }), 'no-item @0x14b838');
  assert.equal(rop5HudControlGate('observeBtn', { observeVisible: true, guestFlag: 1 }), 'guest-flag @0x14b2e4');
  assert.equal(rop5HudControlGate('backBtn', { backVisible: false, mapBackScp: -1 }), 'back-hidden @0x14aedc');
  assert.equal(rop5HudControlGate('talkBtn', { talkVisible: false, talkEvent: -1 }), 'talk-hidden @0x14b3f4');

  const baseState = {
    guestFlag: 0, tutoAvailable: 1, closeMode: -1,
    itemActive: true, backVisible: true, mapBackScp: 77, talkVisible: true, talkEvent: 88, observeVisible: true,
  };
  for (const [ctrl, check] of [
    ['passToggle', (s) => s.verdict.togglePass === true && s.verdict.consumed === true],
    ['itemBut', (s) => s.verdict.closeThisForm === 3 && s.verdict.art === 'open'],
    ['backBtn', (s) => s.verdict.closeThisForm === 1 && s.verdict.mapBackScp === 77],
    ['talkBtn', (s) => s.verdict.talkEvent === 88 && s.verdict.art === 'disappear'],
    ['observeBtn', (s) => s.verdict.refusal === null && s.verdict.observeOn === true], // [P5-G26] offline grant request
  ]) {
    const [cx, cy] = centerOf(ctrl);
    assert.equal(rop5HudHitTest(cx, cy, surface, form, baseState), ctrl);
    const down = rop5HudTouchStep(baseState, 'press', cx, cy, surface, form);
    assert.equal(down.control, ctrl);
    const rel = rop5HudTouchStep({ ...baseState, capturedControl: down.nextCaptured }, 'release', cx, cy, surface, form);
    assert.ok(check(rel), `verdict for ${ctrl}`);
  }
  assert.equal(rop5HudUnreadVariant(0), null);
  assert.equal(rop5HudUnreadVariant(1).dataIdx, 1);
  assert.equal(rop5HudUnreadVariant(12).dataIdx, 0);
  assert.equal(rop5HudUnreadVariant(120).dataIdx, 2);

  const forms = await rop5RouterForms(async (rel) => new Uint8Array(fs.readFileSync(path.join(ROOT, 'public', 'assets5', rel))));
  const router = createRoP5FormRouter({ forms, surface });
  router.open('profile');
  assert.equal(router.stackOf().at(-1).formId, 66);
});
});

// --- tests/rop5-minigame-dial.test.js ---
await __suiteDescribe("rop5-minigame-dial", async () => {
/**
 * RoP5 dial-lock minigame (op245, form 42) — G-MG-7 / P5-C35.
 *
 * Native expectations are byte-derived this batch from
 * `libmyst.original.arm32` (see src/ui/rop5/mg-dial.js header):
 *  - install @0x113676: boolnorm(u16@8), sxtb x4, sxth x2 -> Run @0x1630c4
 *  - SetDialLockParam @0x1628c0: targets [0x138..0x13b], count of >=0
 *    at [0x140] (-1 sentinel), success [0x148], cancel [0x14c]
 *  - sector 7.2deg (0x40e66666 @0x162162), number formula @0x162a7c-ae
 *  - commit memcmp @0x162b30 -> ChangeState(1|2) @0x162354, sounds
 *    63/64/65/66/67, fade close + RunEventScript([0x144]) @0x1624e8
 * Shipped launchers pinned here: block 153022 (0,13,20,41,-1,27,28)
 * and block 22034 (1,7,34,27,-1,35,36) operand shapes.
 */

const GEO = { cx: 480, cy: 320, radius: 120 }; // press samples must sit in the 60..160 annulus
const SHIPPED_153022 = { enabled: false, targets: [13, 20, 41, -1], successScript: 27, cancelScript: 28 };
const SHIPPED_22034 = { enabled: true, targets: [7, 34, 27, -1], successScript: 35, cancelScript: 36 };

it('native form42 uses the real dial image, animated digit sprites, one OnProcess leg and fresh-block teardown', async () => {
  const geo = await rop5DialFormGeometry(readMinigameBytes);
  assert.deepEqual([geo.cx, geo.cy, geo.radius], [481, 351, 155]);
  assert.deepEqual(geo.cancelRect, { x: 850, y: 0, w: 110, h: 110 });
  let st = createRoP5DialLock({ targets: [0, 0, -1, -1] }, geo);
  const plan = roP5DialPlan(roP5DialSurface(st));
  assert.ok(plan.ops.some((op) => op.role === 'dial-face' && op.setNo === 501 && op.imageIdx === 1));
  // Untouched dial: the 9-cut number-box intro is held at cut 0 and the
  // digit slots stay hidden until interaction begins.
  assert.equal(plan.ops.filter((op) => op.role === 'dial-number').length, 0);
  while (st.state !== ROP5_DIAL_STATE.INPUT) st = stepRoP5DialLock(st);
  for (let n = 0; n < 9; n += 1) st = stepRoP5DialLock(st);
  st = rotateRoP5DialLock(st, 1);
  assert.equal(roP5DialPlan(roP5DialSurface(st)).ops.filter((op) => op.role === 'dial-number').length, 4);
  const calls = [];
  const ctx = { save() {}, restore() {}, translate: (...v) => calls.push(['translate', ...v]),
    rotate: (v) => calls.push(['rotate', v]), drawImage: (...v) => calls.push(['image', ...v]) };
  const face = plan.ops.find((op) => op.role === 'dial-face');
  paintRoP5Scene(ctx, { ops: [face] }, { imageAt: () => ({ w: 311, h: 311, drawable: 'original-501-1' }) });
  assert.deepEqual(calls[0], ['translate', 481, 351]);
  assert.deepEqual(calls[2], ['image', 'original-501-1', -155, -155]);
  const hostCtx = new Proxy({ fail: false }, {
    get: (obj, key) => key === 'fillRect' ? () => { if (obj.fail) throw new Error('paint failure reproducer'); }
      : key in obj ? obj[key] : () => {},
  });
  const { play } = await minigameHost(245, [...mgU16(0), 0, 0, 255, 255, ...mgU16(1506), ...mgU16(1507)], { dialCenter: () => geo, ctx2d: hostCtx });
  for (let n = 0; n < 12; n += 1) play.frame();
  const point = { x: geo.cx + 100, y: geo.cy };
  play.frame([
    { seq: 1, kind: 'touch', phase: 'press', ...point },
    { seq: 2, kind: 'touch', phase: 'moved', x: geo.cx, y: geo.cy - 100 },
    { seq: 3, kind: 'touch', phase: 'release', ...point },
  ]);
  let f = play.frame();
  assert.equal(f.runner.dial.index, 0, 'press wins when Up finds no existing capture; Move is not also applied');
  play.frame([{ seq: 4, kind: 'touch', phase: 'release', ...point }]);
  f = play.frame();
  assert.equal(f.runner.dial.index, 1);
  play.frame([{ seq: 5, kind: 'touch', phase: 'press', ...point }]);
  play.frame([{ seq: 6, kind: 'touch', phase: 'release', ...point }]);
  for (let n = 0; n < 90 && !play.status().events.includes('dial:1506'); n += 1) play.frame();
  assert.ok(play.status().events.includes('dial:1506'));
  play.startBlock(1505);
  play.frame();
  hostCtx.fail = true;
  play.frame();
  assert.equal(play.phaseOf(), 'refused');
  hostCtx.fail = false;
  play.startBlock(1506);
  f = play.frame();
  assert.ok(!f.ops.includes('dial-image'), 'new block never paints an old mounted dial');
});

function toInput(st) {
  let next = st;
  for (let i = 0; i < 12 && next.state === ROP5_DIAL_STATE.FADE_IN; i += 1) {
    next = stepRoP5DialLock(next);
  }
  assert.equal(next.state, ROP5_DIAL_STATE.INPUT);
  return next;
}

function enterNumber(st, number) {
  // rotate(+s) lowers the number by s (native mapping); take the
  // shortest sector path, then press+release to commit.
  const cur = st.currentNumber;
  const plusSteps = ((cur - number) % 50 + 50) % 50;
  const usePlus = plusSteps <= 25;
  let next = rotateRoP5DialLock(st, usePlus ? plusSteps : -(50 - plusSteps));
  assert.equal(next.currentNumber, number, `rotate to ${number}`);
  next = pressRoP5DialLock(next, GEO.cx + GEO.radius, GEO.cy).state;
  return releaseRoP5DialLock(next).state;
}

function finish(st) {
  // sprite-a 11 + hold 31 + sprite-b 10 + fade-out 11 = 63 frames.
  let next = st;
  for (let i = 0; i < 80 && !next.finished; i += 1) next = stepRoP5DialLock(next);
  assert.equal(next.finished, true);
  return next;
}

describe('dial-lock params (SetDialLockParam @0x1628c0)', () => {
  it('count stops at the first negative (loop `blt` exit @0x1628fa)', () => {
    const st = createRoP5DialLock(
      { enabled: true, targets: [5, 9, -1, 3], successScript: 10, cancelScript: 11 }, GEO,
    );
    assert.equal(st.count, 2);
    assert.deepEqual([...st.targets], [5, 9]);
  });

  it('counts only non-negative targets (the -1 sentinel excludes slot 4)', () => {
    const st = createRoP5DialLock(SHIPPED_153022, GEO);
    assert.equal(st.count, 3);
    assert.deepEqual([...st.targets], [13, 20, 41]);
    assert.equal(st.state, ROP5_DIAL_STATE.FADE_IN);
    assert.equal(st.fade, 100);
    assert.equal(st.successScript, 27);
    assert.equal(st.cancelScript, 28);
    assert.equal(st.enabled, false);
  });

  it('keeps four targets when no sentinel is present', () => {
    const st = createRoP5DialLock(
      { enabled: true, targets: [1, 2, 3, 4], successScript: 10, cancelScript: 11 }, GEO,
    );
    assert.equal(st.count, 4);
    assert.deepEqual([...st.targets], [1, 2, 3, 4]);
  });

  it('accepts degenerate params like native (count 0/1, target > 49)', () => {
    // SetDialLockParam stores any s8 and counts 0..4 (@0x1628c0-926);
    // shipped launchers never do this, but the form still opens.
    const one = createRoP5DialLock({ enabled: true, targets: [5, -1, -1, -1], successScript: 1, cancelScript: 2 }, GEO);
    assert.equal(one.count, 1);
    const big = createRoP5DialLock({ enabled: true, targets: [50, 7, -1, -1], successScript: 1, cancelScript: 2 }, GEO);
    assert.deepEqual([...big.targets], [50, 7]);
    const zero = toInput(createRoP5DialLock(
      { enabled: false, targets: [-1, -1, -1, -1], successScript: 1, cancelScript: 2 }, GEO,
    ));
    assert.equal(zero.count, 0);
    // Count 0: ProcChange bails (@0x162a74-78) — release commits
    // nothing, only the cancel button exits.
    let st = pressRoP5DialLock(zero, GEO.cx + 100, GEO.cy).state;
    st = releaseRoP5DialLock(st).state;
    assert.deepEqual([...st.entered], []);
    assert.equal(finish(cancelRoP5DialLock(st).state).fired, 2);
  });
});

describe('dial number formula (__ProcChangeDialNumber @0x162a60)', () => {
  it('maps angle to number with the native wrap and half-sector rounding', () => {
    assert.equal(roP5DialNumberFromAngle(0), 0);
    assert.equal(roP5DialNumberFromAngle(7.2), 49);
    assert.equal(roP5DialNumberFromAngle(266.4), 13);
    assert.equal(roP5DialNumberFromAngle(352.8), 1);
    assert.equal(roP5DialNumberFromAngle(180), 25);
  });

  it('angleFromNumber inverts numberFromAngle at sector centres', () => {
    for (const n of [0, 1, 7, 13, 20, 27, 34, 41, 49]) {
      assert.equal(roP5DialNumberFromAngle(roP5DialAngleFromNumber(n)), n, `n=${n}`);
    }
  });

  it('draws two digits (idiv tens + remainder @0x162ac6-e8)', () => {
    assert.deepEqual([...roP5DialDigits(41)], [4, 1]);
    assert.deepEqual([...roP5DialDigits(7)], [0, 7]);
    assert.deepEqual([...roP5DialDigits(0)], [0, 0]);
  });
});

describe('dial fade-in (__ChangeState(3) -> ForeLayer @0x162481)', () => {
  it('test-before-step: fade hits 0 on frame 10, INPUT lands on frame 11', () => {
    // ForeLayer @0x1624a4-b0: fade <= 0 -> ChangeState(0), else -10.
    let st = createRoP5DialLock(SHIPPED_153022, GEO);
    for (let i = 0; i < 10; i += 1) st = stepRoP5DialLock(st);
    assert.equal(st.state, ROP5_DIAL_STATE.FADE_IN);
    assert.equal(st.fade, 0);
    st = stepRoP5DialLock(st);
    assert.equal(st.state, ROP5_DIAL_STATE.INPUT);
    assert.equal(st.fade, 0);
  });

  it('ignores rotation before INPUT (OnProcess state-0 gate @0x162bec)', () => {
    const st = createRoP5DialLock(SHIPPED_153022, GEO);
    const out = rotateRoP5DialLock(st, 5);
    assert.equal(out.currentNumber, 0);
    assert.equal(out.angle, 0);
  });
});

describe('dial verdicts (memcmp @0x162b30 -> __ChangeState @0x162354)', () => {
  it('entering the shipped 153022 combination succeeds: result 27, sounds 64..65,66', () => {
    let st = toInput(createRoP5DialLock(SHIPPED_153022, GEO));
    st = enterNumber(st, 13);
    assert.deepEqual([...st.entered], [13]);
    assert.equal(st.sounds.at(-1), 65); // entry advance @0x162ba8
    st = enterNumber(st, 20);
    st = enterNumber(st, 41);
    assert.equal(st.state, ROP5_DIAL_STATE.SUCCESS);
    assert.equal(st.result, 27); // [0x144]=[0x148] @0x1623cc
    assert.equal(st.sounds.at(-1), 66); // @0x1623d6
    assert.equal(st.sounds.filter((s) => s === 65).length, 2, 'two entry advances');
    assert.ok(st.sounds.filter((s) => s !== 65 && s !== 66).every((s) => s === 64), 'bool off -> plain ticks');
    const done = finish(st);
    assert.equal(done.fired, 27); // RunEventScript @0x1624e8
    assert.equal(done.fade, 100);
  });

  it('a wrong final number fails: result is the cancel script, sound 67', () => {
    let st = toInput(createRoP5DialLock(SHIPPED_153022, GEO));
    st = enterNumber(st, 13);
    st = enterNumber(st, 20);
    st = enterNumber(st, 40);
    assert.equal(st.state, ROP5_DIAL_STATE.FAIL);
    assert.equal(st.result, 28); // [0x144]=[0x14c] @0x16240a
    assert.equal(st.sounds.at(-1), 67); // @0x162414
    assert.equal(finish(st).fired, 28);
  });

  it('cancel writes the cancel script and fades out (sound 63, @0x162540)', () => {
    let st = toInput(createRoP5DialLock(SHIPPED_153022, GEO));
    st = enterNumber(st, 13);
    const out = cancelRoP5DialLock(st);
    assert.equal(out.state.state, ROP5_DIAL_STATE.FADE_OUT);
    assert.equal(out.state.result, 28);
    assert.equal(out.state.sounds.at(-1), 63);
    assert.equal(finish(out.state).fired, 28);
  });

  it('hint latch: 65 on a target hit, BG shake clears it on the 4th draw', () => {
    // Latch [0x1df] + shake index [0x1de]=0 set @0x162b9e-a4; the BG
    // draw @0x16229c shakes 4 draws then clears on the 5th (@0x1622ec).
    let st = toInput(createRoP5DialLock(
      { enabled: true, targets: [13, 20, 41, -1], successScript: 27, cancelScript: 28 }, GEO,
    ));
    st = rotateRoP5DialLock(st, -13); // one jump, one tick: lands on 13
    assert.equal(st.currentNumber, 13);
    assert.deepEqual([...st.sounds], [65]);
    assert.equal(st.matchLatched, true);
    st = rotateRoP5DialLock(st, -7); // lands on 20 while still latched
    assert.equal(st.currentNumber, 20);
    assert.equal(st.sounds.at(-1), 64, 'latched hits tick plain (@0x162bc2-c8)');
    for (let i = 0; i < 3; i += 1) st = stepRoP5DialLock(st);
    assert.equal(st.matchLatched, true);
    st = stepRoP5DialLock(st);
    assert.equal(st.matchLatched, false, 'index3 falls through to clear on draw4');
    st = rotateRoP5DialLock(st, -21); // lands on 41
    assert.equal(st.currentNumber, 41);
    assert.equal(st.sounds.at(-1), 65, 'hint sounds again after the reset');
  });

  it('result teardown: sprite-a 11 + hold 31 + sprite-b 10, then the 11-draw fade', () => {
    let st = toInput(createRoP5DialLock(SHIPPED_153022, GEO));
    st = enterNumber(st, 13);
    st = enterNumber(st, 20);
    st = enterNumber(st, 41);
    assert.equal(st.resultPhase, 'sprite-a');
    let frames = 0;
    while (!st.finished && frames < 80) {
      st = stepRoP5DialLock(st);
      frames += 1;
      if (frames === 11) assert.equal(st.resultPhase, 'hold');
      if (frames === 42) assert.equal(st.resultPhase, 'sprite-b');
      if (frames === 52) assert.equal(st.state, ROP5_DIAL_STATE.FADE_OUT);
    }
    assert.equal(frames, 63, '11 + 31 + 10 + 11 frames to the fire');
    assert.equal(st.fired, 27);
    assert.equal(st.holdFrame, 31);
  });
});

describe('dial pointer drag (_cusDialProc__OnProcess @0x162bdc)', () => {
  // Screen coords (y down): a point at screen angle deg around centre.
  const pt = (deg, r = 100) => [
    GEO.cx + r * Math.cos((deg * Math.PI) / 180),
    GEO.cy + r * Math.sin((deg * Math.PI) / 180),
  ];

  it('east -> north enters 12 (executed native trace: angle -86.4)', () => {
    let st = toInput(createRoP5DialLock(SHIPPED_153022, GEO));
    st = pressRoP5DialLock(st, ...pt(0)).state; // east, dist 100
    assert.equal(st.dragging, true);
    st = moveRoP5DialLock(st, ...pt(0)).state; // first sample baselines only
    assert.equal(st.currentNumber, 0);
    st = moveRoP5DialLock(st, ...pt(-90)).state; // north (screen up)
    assert.equal(st.currentNumber, 12);
    const out = releaseRoP5DialLock(st);
    assert.deepEqual([...out.state.entered], [12]);
    assert.equal(out.fx[0].type, 'dial-enter');
  });

  it('press captures only inside the 60..160 annulus (@0x162c92-b0)', () => {
    const st = toInput(createRoP5DialLock(SHIPPED_153022, GEO));
    for (const d of [0, 30, 59, 161, 200]) {
      const out = pressRoP5DialLock(st, GEO.cx + d, GEO.cy);
      assert.equal(out.state.dragging, false, `dist ${d} must not capture`);
      const rel = releaseRoP5DialLock(out.state);
      assert.deepEqual([...rel.state.entered], [], `dist ${d} release commits nothing`);
    }
    for (const d of [60, 100, 160]) {
      assert.equal(pressRoP5DialLock(st, GEO.cx + d, GEO.cy).state.dragging, true, `dist ${d}`);
    }
  });

  it('out-of-annulus moves drop the sample and un-baseline (@0x162dd8-f6)', () => {
    let st = toInput(createRoP5DialLock(SHIPPED_153022, GEO));
    st = pressRoP5DialLock(st, ...pt(0)).state;
    st = moveRoP5DialLock(st, ...pt(0)).state; // baseline
    st = moveRoP5DialLock(st, GEO.cx + 400, GEO.cy).state; // dropped
    assert.equal(st.currentNumber, 0);
    st = moveRoP5DialLock(st, ...pt(-90)).state; // re-baselines only
    assert.equal(st.currentNumber, 0);
    st = moveRoP5DialLock(st, ...pt(180)).state; // -90 -> 180 wraps to -90 travel
    assert.equal(st.currentNumber, 12);
  });

  it('idle >2 frames arms the 20px deadzone that swallows one sample (@0x162f12)', () => {
    let st = toInput(createRoP5DialLock(SHIPPED_153022, GEO));
    st = pressRoP5DialLock(st, ...pt(0)).state;
    st = moveRoP5DialLock(st, ...pt(0)).state; // baseline
    for (let i = 0; i < 4; i += 1) st = stepRoP5DialLock(st); // idle, held (move frame + 3)
    assert.ok(st.deadzone > 0, 'deadzone armed');
    st = moveRoP5DialLock(st, ...pt(-90)).state; // swallowed by the budget
    assert.equal(st.currentNumber, 0);
    st = moveRoP5DialLock(st, ...pt(-90)).state; // re-baseline
    assert.equal(st.currentNumber, 0);
    st = moveRoP5DialLock(st, ...pt(180)).state;
    assert.equal(st.currentNumber, 12);
  });

  it('no published centre refuses the pointer legs by name', () => {
    const st = toInput(createRoP5DialLock(SHIPPED_153022, {}));
    const out = pressRoP5DialLock(st, 10, 10);
    assert.equal(out.fx[0].type, 'refusal');
    assert.match(out.fx[0].reason, /rop5-dial-geometry-unsettled/);
    // The step legs stay drivable without geometry.
    assert.equal(rotateRoP5DialLock(st, 1).currentNumber, 49);
  });

  it('surface projects phase, digits and entered slots', () => {
    let st = toInput(createRoP5DialLock(SHIPPED_153022, GEO));
    st = enterNumber(st, 13);
    const s = roP5DialSurface(st);
    assert.equal(s.phase, 'input');
    assert.deepEqual([...s.entered], [13]);
    assert.deepEqual([...s.enteredDigits[0]], [1, 3]);
    assert.equal(s.count, 3);
    assert.equal(s.finished, false);
  });
});

// ---- VM dispatch (op245 case @0x113676 -> dial park @0x110472) ----
const here = path.dirname(fileURLToPath(__TESTS_URL));
const root = path.resolve(here, '..');
const smeta = JSON.parse(fs.readFileSync(
  path.join(root, 'tests/fixtures/rop5-script/streams.json'), 'utf8',
));
const sbin = fs.readFileSync(path.join(root, 'tests/fixtures/rop5-script/streams.bin'));
const realChunk = (i) => {
  const e = smeta[i];
  return { bytes: sbin.subarray(e.streamOff, e.streamOff + e.streamLen), bank: e.bank, count: e.hdrB };
};
const WW = { u8: 1, i8: 1, u16: 2, i16: 2, u32: 4 };
const u16le = (v) => [v & 0xff, (v >> 8) & 0xff];
const u32le = (v) => [v & 0xff, (v >> 8) & 0xff, (v >> 16) & 0xff, (v >> 24) & 0xff];
const minFwd = (op) => {
  let m = 0;
  for (const [w, off] of (ROP5_OPCODES[op].av ?? [])) m = Math.max(m, off + WW[w] - 8);
  return m;
};
const buildChunk = (blocks) => {
  const out = [];
  let prevFwd = -1;
  const push = (op, arg, f4, f5, f6, argc) => {
    const fwd = arg.length;
    const bwd = prevFwd < 0 ? 0 : prevFwd;
    out.push(op & 0xff, (op >> 8) & 0xff, fwd, bwd, f4, f5, f6, argc, ...arg);
    prevFwd = fwd;
  };
  for (const b of blocks) {
    push(1, u32le(b.id), 0, 0, 0, 1);
    for (const c of b.cmds) {
      const arg = [...(c.args ?? [])];
      while (arg.length < minFwd(c.op)) arg.push(0);
      push(c.op, arg, c.f4 ?? 0, c.f5 ?? 0, c.f6 ?? 0, c.argc ?? Math.max(0, ROP5_OPCODES[c.op].argc));
    }
  }
  const bytes = new Uint8Array(out.length + 1);
  bytes.set(out, 0);
  const markers = blocks.length + blocks.reduce((n, b) => n + b.cmds.filter((c) => c.op === 1).length, 0);
  return { bytes, bank: out.length, count: markers };
};
const stub = () => ({
  getMainCharacter: () => 0, setMainCharacter: () => 0,
  getSwitchCollData: () => 0, getSwitchClearChapter: () => 0,
  checkCursor: () => 0, isHaveItemIdx: () => 0, getSwitchExtra: () => 0,
  getSwitchEvent: () => 0, setSwitchEvent: () => 0,
  getSelectPrecheck: () => ({ a: 0, b: 0 }), isItemCursorState: () => false,
  getItemCursor: () => 0, readMgrByte: () => 0, getLoadingGuard: () => 1,
  isFormType1Open: () => false, isInquiryFormOpen: () => false,
  getSwitchGoalIdx: () => 0, getSwitchGoalShown: () => 0,
  setSwitchGoalShown: () => {}, getGoalRow: () => ({ withinRange: false, active: 1, startShown: -1 }),
  setSwitchGoalState: () => {}, getSwitchNetGuard: () => 0,
  startBigGoalIdx: () => {}, getTalkCharBefMotData: () => 0,
});
// op245 arg image: u16@8, i8@10..13, i16@14, i16@16 (offsets - 8).
const dialArgs = ({ u16 = 0, targets = [13, 20, 41, -1], success = 27, cancel = 28 } = {}) => [
  ...u16le(u16),
  targets[0] & 0xff, targets[1] & 0xff, targets[2] & 0xff, targets[3] & 0xff,
  ...u16le(success & 0xffff), ...u16le(cancel & 0xffff),
];

describe('op245 VM dispatch (install @0x113676, poll @0x110472)', () => {
  it('parks on minigame-dial-lock, publishes S01 params, fires via resolveMinigameDialLock', () => {
    const s = createRoP5Session({
      chunks: new Map([[1, realChunk(1)], [3, buildChunk([
        { id: 1501, cmds: [{ op: 245, args: dialArgs({}) }, { op: 26 }] },
        // Hold the result briefly so its takeover is visible before End.
        { id: 1527, cmds: [{ op: 125, args: u32le(30) }, { op: 26 }] },
      ])]]),
      gameState: stub(),
      rng: () => 0x12345678,
    });
    s.fireBlock(1501);
    const st1 = s.tick(1000);
    assert.equal(st1.state, 'busy');
    assert.deepEqual(st1.waits, ['minigame-dial-lock']);
    const evs = s.takeEvents().filter((e) => e.k === 'minigame' && e.op === 245);
    assert.equal(evs.length, 1);
    assert.equal(evs[0].formId, 42);
    assert.deepEqual(evs[0].params, { dial: 0, b: [13, 20, 41, -1], p5: 27, p6: 28 });
    s.loadDefOffset(1500, false);
    s.resolveMinigameDialLock(27);
    // FireScript schedules the new block through the engine pump; the
    // first tick can yield while installing it (S01 keeps that cadence).
    let st2;
    for (let i = 0; i < 8; i += 1) {
      st2 = s.tick(1016 + i * 16);
      if (st2.waits.includes('delay-frames')) break;
    }
    assert.equal(st2.state, 'busy');
    assert.equal(st2.block, 1527, 'result fires once through the S01 band-relative verb');
    assert.deepEqual(st2.waits, ['delay-frames'], 'minigame wait was released');
    for (let i = 0; i < 40; i += 1) {
      st2 = s.tick(1200 + i * 16);
      if (st2.state === 'done') break;
    }
    assert.equal(st2.state, 'done', 'result and launcher both finish');
  });

  it('hint bool is equality-to-one (sub/rsbs/adc @0x1136d6-e0), not nonzero', () => {
    // Executed native dispatch vectors: words 0/1/2/9/65535 -> 0/1/0/0/0.
    for (const [word, enabled] of [[0, false], [1, true], [2, false], [9, false], [65535, false]]) {
      const s = createRoP5Session({
        chunks: new Map([[1, realChunk(1)], [3, buildChunk([
          { id: 1502, cmds: [{ op: 245, args: dialArgs({ u16: word, targets: [7, 34, 27, -1], success: 35, cancel: 36 }) }, { op: 26 }] },
        ])]]),
        gameState: stub(),
        rng: () => 0x12345678,
      });
      s.fireBlock(1502);
      s.tick(1000);
      const ev = s.takeEvents().find((e) => e.k === 'minigame' && e.op === 245);
      assert.equal(ev.params.dial, Number(enabled), `word ${word}`);
      assert.deepEqual(ev.params.b, [7, 34, 27, -1]);
      s.resolveMinigameDialLock();
      assert.equal(s.tick(1016).state, 'done');
      assert.equal(s.state().finishedBlock, 1502, 'bare release fires nothing');
    }
  });
});

// ---- Boot playthrough (handleTouch -> frame -> fireBlock) ----
describe('op245 boot playthrough (shipped block 153022 operands)', () => {
  const GEO_BOOT = { cx: 480, cy: 320, radius: 155, cancelRect: { x: 0, y: 0, w: 110, h: 110 } };
  const ptB = (deg, r = 100) => [
    GEO_BOOT.cx + r * Math.cos((deg * Math.PI) / 180),
    GEO_BOOT.cy + r * Math.sin((deg * Math.PI) / 180),
  ];

  function mountedDial() {
    let clock = 1000;
    const audioCalls = [];
    const audio = {
      playAudioEvent: () => {},
      tickSound: () => {},
      snapshot: () => ({ ch: [], opt: {} }),
      playUiSound: (id) => { audioCalls.push(id); },
    };
    const boot = {
      script: {
        streams: new Map([[1, realChunk(1)], [155, buildChunk([
          { id: 153022, cmds: [{ op: 245, args: dialArgs({}) }, { op: 26 }] },
          { id: 153027, cmds: [{ op: 125, args: u32le(30) }, { op: 26 }] },
          { id: 153028, cmds: [{ op: 125, args: u32le(30) }, { op: 26 }] },
        ])]]),
      },
      ctx2dOf: () => null,
      suspendedOf: () => false,
    };
    const tables = { sheets: { SET_01: { count: 0, rows: new Uint8Array(), stride: 1 } } };
    const play = createRoP5PlayLoop({
      boot, tables, audio,
      surface: { width: 960, height: 640 },
      now: () => clock,
      measure: (_b, _p, len) => len * 7,
      rng: () => 123,
      dialCenter: () => GEO_BOOT,
    });
    const frame = () => { clock += 16; return play.frame(); };
    const touch = (phase, x, y) => play.handleTouch({ seq: 1, kind: 'touch', phase, x, y });
    play.startBlock(153022);
    play.sessionOf().loadDefOffset(153000, false);
    return { play, frame, touch, audioCalls };
  }

  function toDialInput(m) {
    let f;
    for (let i = 0; i < 20; i += 1) {
      f = m.frame();
      if (f.runner?.dial?.phase === 'input') return f;
    }
    throw new Error(`dial never reached input: ${JSON.stringify(f?.runner?.dial)}`);
  }

  function enterViaTouch(m, target) {
    // Shortest signed number travel; pointer screen-delta = -travel*7.2.
    const before = m.frame().runner.dial.currentNumber;
    assert.ok(Number.isInteger(before), 'live dial mounted on the loop surface');
    let travel = ((target - before) % 50 + 50) % 50;
    if (travel > 25) travel -= 50;
    const deltaDeg = -travel * 7.2;
    m.touch('press', ...ptB(0));
    m.frame();
    m.touch('moved', ...ptB(0)); // baseline sample
    m.frame();
    m.touch('moved', ...ptB(deltaDeg));
    m.frame();
    m.touch('release', ...ptB(deltaDeg));
    m.frame();
  }

  it('success: touch-entering 13/20/41 fires relative 27 with paint + sounds', () => {
    const m = mountedDial();
    const f0 = toDialInput(m);
    assert.deepEqual(f0.waits, ['minigame-dial-lock']);
    assert.ok(f0.ops.includes('dial-image'), 'scene plan carries the dial op');
    enterViaTouch(m, 13);
    enterViaTouch(m, 20);
    enterViaTouch(m, 41);
    let f;
    for (let i = 0; i < 120; i += 1) {
      f = m.frame();
      if (f.block === 153027 && !f.waits?.includes('minigame-dial-lock')) break;
    }
    assert.ok(!f.waits?.includes('minigame-dial-lock'), 'dial park released');
    assert.equal(f.block, 153027, 'success fires the authored relative result');
    assert.equal(f.refusal, null);
    assert.equal(m.play.status().events.filter((e) => e === 'dial:27').length, 1);
    assert.ok(m.audioCalls.includes(65), 'entry-advance sound routed');
    assert.ok(m.audioCalls.includes(66), 'success sound routed');
  });

  it('cancel: a tap inside the form-42 cancel rect fires relative 28', () => {
    const m = mountedDial();
    toDialInput(m);
    m.touch('press', 20, 20);
    const rel = m.touch('release', 20, 20);
    assert.equal(rel.verb, 'dial-cancel');
    let f;
    for (let i = 0; i < 40; i += 1) {
      f = m.frame();
      if (f.block === 153028 && !f.waits?.includes('minigame-dial-lock')) break;
    }
    assert.ok(!f.waits?.includes('minigame-dial-lock'), 'dial park released by cancel');
    assert.equal(f.block, 153028, 'cancel fires the authored relative result');
    assert.equal(f.refusal, null);
    assert.equal(m.play.status().events.filter((e) => e === 'dial:28').length, 1);
    assert.ok(m.audioCalls.includes(63), 'cancel sound routed');
  });
});
});

// --- tests/rop5-minigame-jigsow.test.js ---
await __suiteDescribe("rop5-minigame-jigsow", async () => {
/** RoP5 (Gray City) form-37 Jigsaw proofs (P5-C31, op240).
 *
 * Every expectation is derived from the guest bytes re-read this batch
 * (libmyst.original.arm32): Run @0x163df8, SetJigsowParam @0x163b7c,
 * __Update @0x16374c, __ChangeState @0x1635c8, _pnlProc__OnDraw
 * @0x163a41, _pnlCancelBtn__OnKeypress @0x163650, __DrawPuzzlePiece
 * @0x16345c. The shipped launchers are (row, success, cancel) =
 * (1,11,12) at block 27051 and (2,13,14) at blocks 68012/68016.
 */



const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const XLSX = path.join(ROOT, 'public', 'assets5', 'blobs', 'xlsx.png', 'container.bin');
const tables = parseRoP5Tables(new Uint8Array(fs.readFileSync(XLSX)));

test('PlayUISoundFx @0x10f758 maps minigame UI ids through SET_31', () => {
  // Loader @0x18d1b0 installs SET_31 at +0x70; ldrsh/ldrsb/ldrh
  // @0x10f770-0x10f79a decode SOUND, channel, volume, and 0 -> one loop.
  for (const [ui, sound, vol] of [
    [37, 51, 100], [39, 47, 100], [40, 61, 100], [41, 37, 100],
    [42, 34, 100], [43, 35, 100], [44, 38, 100], [45, 37, 100],
    [56, 169, 100], [57, 48, 100], [58, 49, 100], [59, 37, 100],
    [60, 169, 100], [62, 88, 100], [63, 37, 100], [64, 39, 60],
    [65, 51, 100], [66, 88, 100], [67, 139, 100],
  ]) {
    assert.deepEqual(rop5UiSoundFromTable(tables, ui), {
      k: 'uiSound', id: sound, ch: 2, loop: 1, vol,
    });
  }
  assert.throws(() => rop5UiSoundFromTable(tables, 185), /outside SET_31/);
});
const BOARD = { x: 10, y: 20, w: 480, h: 360 }; // pieceW 120, pieceH 120 on 4x3

test('native hidden Cancel ignores INTRO; press wins over release in the same draw, then real pieces solve', async () => {
  assert.equal(cancelRoP5Jigsow(makeGame()).state, ROP5_JIGSOW_STATE.INTRO);
  const form = parseRoP5Form(readMinigameBytes('blobs/gameui.png/1_36.bin'), { formIndex: 36 });
  assert.ok(form.regOrder[8].idWord & 0x8000, 'Cancel authored hidden before ChangeState(0)');
  const router = { formOf: (id) => id === 37 ? form : null, stackOf: () => [], vmVerbs: () => [] };
  const { play } = await minigameHost(240, [...mgU32(0), ...mgU16(1506), ...mgU16(1507)], { router, rng: () => 0 });
  for (let i = 0; i < 12; i += 1) play.frame();
  const g = play.jigsowOf();
  const p = g.pieces[g.order.at(-1)];
  const box = roP5JigsowPieceBox(g, p);
  play.frame([
    { seq: 1, kind: 'touch', phase: 'press', x: box.x + 1, y: box.y + 1 },
    { seq: 2, kind: 'touch', phase: 'release', x: box.x + 1, y: box.y + 1 },
  ]);
  assert.equal(g.drag.id, p.id);
  assert.equal(p.state, 0, 'same-frame release was not a second __Update leg');
  play.frame([{ seq: 3, kind: 'touch', phase: 'release', x: box.x + 1, y: box.y + 1 }]);
  assert.ok(planRoP5Jigsow(g).ops.some((op) => op.role === 'jigsow-cancel' && op.sprite.setNo === 263 && op.x === 851));
  let seq = 4;
  while (g.order.length > 0) {
    const id = g.order.at(-1);
    const from = roP5JigsowPieceBox(g, g.pieces[id]);
    const target = roP5JigsowTargetBox(g, id);
    play.frame([{ seq: seq++, kind: 'touch', phase: 'press', x: from.x + 1, y: from.y + 1 }]);
    play.frame([{ seq: seq++, kind: 'touch', phase: 'moved', x: target.x + 1, y: target.y + 1 }]);
    play.frame([{ seq: seq++, kind: 'touch', phase: 'release', x: target.x + 1, y: target.y + 1 }]);
    assert.equal(g.pieces[id].state, 2);
  }
  for (let n = 0; n < 100 && !play.status().events.includes('jigsow:1506'); n += 1) play.frame();
  assert.ok(play.status().events.includes('jigsow:1506'));
});

const TRAY = { x: BOARD.x - 79, y: BOARD.y - 83, w: 710, h: 460 }; // id2 vs id3 deltas

function makeGame(overrides = {}) {
  return createRoP5Jigsow({
    tables,
    row: 2, // shipped block 68016 operands (2,13,14)
    success: 13,
    cancel: 14,
    board: BOARD,
    tray: TRAY,
    rand: () => 0,
    ...overrides,
  });
}

function toPlaying(game) {
  for (let i = 0; i < 20 && game.state !== ROP5_JIGSOW_STATE.PLAYING; i += 1) {
    stepRoP5Jigsow(game);
  }
  assert.equal(game.state, ROP5_JIGSOW_STATE.PLAYING);
  return game;
}

function solveTail(game) {
  // the stack is fully overlapped (rand 0): the tail-first press grabs
  // the TOPMOST piece = the tail of the unplaced list (native @0x163796)
  const id = game.order[game.order.length - 1];
  const piece = game.pieces[id];
  const box = roP5JigsowPieceBox(game, piece);
  pressRoP5Jigsow(game, box.x + 1, box.y + 1);
  assert.equal(game.drag?.id, id, `press grabs topmost piece ${id}`);
  const target = roP5JigsowTargetBox(game, id);
  moveRoP5Jigsow(game, target.x + 1, target.y + 1);
  releaseRoP5Jigsow(game);
  assert.equal(piece.state, 2, `piece ${id} snapped`);
  return id;
}

test('SET_28 rows decode like SetJigsowParam @0x163b7c (image u32@0, cols u8@4, rows u8@6)', () => {
  assert.deepEqual(roP5JigsowRow(tables, 0), { row: 0, image: 452, cols: 4, rows: 3, count: 12 });
  assert.deepEqual(roP5JigsowRow(tables, 1), { row: 1, image: 453, cols: 4, rows: 3, count: 12 });
  assert.deepEqual(roP5JigsowRow(tables, 2), { row: 2, image: 943, cols: 4, rows: 3, count: 12 });
  assert.deepEqual(roP5JigsowRow(tables, 3), { row: 3, image: 942, cols: 4, rows: 3, count: 12 });
  // rows 4+ carry image -1: no shipped launcher uses them, fail closed
  assert.throws(() => roP5JigsowRow(tables, 4), /mg-jigsow-bad-row/);
  assert.throws(() => roP5JigsowRow(tables, 99), /mg-jigsow-bad-row/);
});

test('board geometry: pieceW=w/cols, home cell col=id%cols row=id/cols (@0x1636e4)', () => {
  const game = makeGame();
  assert.equal(game.formId, ROP5_JIGSOW_FORM);
  assert.equal(game.formId, 37);
  assert.equal(game.image, 943);
  assert.equal(game.pieceW, 120);
  assert.equal(game.pieceH, 120);
  assert.deepEqual(roP5JigsowTargetBox(game, 0), { x: 10, y: 20, w: 120, h: 120, col: 0, row: 0 });
  assert.deepEqual(roP5JigsowTargetBox(game, 1), { x: 130, y: 20, w: 120, h: 120, col: 1, row: 0 });
  assert.deepEqual(roP5JigsowTargetBox(game, 4), { x: 10, y: 140, w: 120, h: 120, col: 0, row: 1 });
  assert.deepEqual(roP5JigsowTargetBox(game, 11), { x: 370, y: 260, w: 120, h: 120, col: 3, row: 2 });
  assert.equal(ROP5_JIGSOW_SNAP, 14); // cmp #0xe @0x16388e
});

test('scatter: (Rand() % ((size-piece)/16)) * 16 per axis, x then y, id order (@0x163bf2)', () => {
  // rangeX = (480-120)/16 = 22 (floor), rangeY = (360-120)/16 = 15
  const seq = [23, 16, 0, 0];
  let i = 0;
  const game = makeGame({ rand: () => seq[i++] });
  assert.equal(game.pieces[0].x, 16); // 23 % 22 = 1 -> 16
  assert.equal(game.pieces[0].y, 16); // 16 % 15 = 1 -> 16
  assert.equal(game.pieces[1].x, 0);
  assert.equal(game.pieces.length, 12);
  assert.deepEqual(game.order, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
});

test('a board rect is required (the native memcpy source is the mounted sprite)', () => {
  assert.throws(
    () => createRoP5Jigsow({ tables, row: 2, success: 13, cancel: 14 }),
    /mg-jigsow-board-required/,
  );
});

test('intro: ChangeState(3) black fade decays 100 -> 0, then play (state 0)', () => {
  const game = makeGame();
  assert.equal(game.state, ROP5_JIGSOW_STATE.INTRO);
  assert.equal(game.fade, 100);
  assert.equal(game.fadeColor, 0xff000000);
  for (let f = 0; f < 10; f += 1) stepRoP5Jigsow(game);
  assert.equal(game.fade, 0);
  assert.equal(game.state, ROP5_JIGSOW_STATE.INTRO); // gate is checked first
  stepRoP5Jigsow(game);
  assert.equal(game.state, ROP5_JIGSOW_STATE.PLAYING);
});

test('press scans tail-first (topmost), raises it, plays sound 42; a press clears the grab', () => {
  const game = toPlaying(makeGame()); // every piece scattered to (0,0)
  pressRoP5Jigsow(game, BOARD.x + 1, BOARD.y + 1);
  assert.equal(game.drag.id, 11); // tail of the list = drawn on top (@0x163796)
  assert.equal(game.order[game.order.length - 1], 11); // raised to back
  assert.deepEqual(takeRoP5JigsowSounds(game), [ROP5_JIGSOW_SOUNDS.GRAB]);
  assert.equal(ROP5_JIGSOW_SOUNDS.GRAB, 42);
  // a second press restarts the grab decision ([0xdc]=0 @0x163788): an
  // empty point leaves NO drag (a stuck drag can always be recovered)
  pressRoP5Jigsow(game, BOARD.x + BOARD.w + 50, BOARD.y + BOARD.h + 50);
  assert.equal(game.drag, null);
});

test('drag clamps to the tray and a fling loses the grab; release within 14px snaps', () => {
  const game = toPlaying(makeGame());
  const piece = game.pieces[11]; // topmost of the stack
  const box0 = roP5JigsowPieceBox(game, piece);
  pressRoP5Jigsow(game, box0.x + 1, box0.y + 1);
  assert.equal(game.drag.id, 11);
  // fling far past the tray: clamped to tray-piece (511,257 rel), and the
  // touch outside the clamped piece clears the grab (@0x1639c4-@0x163a08)
  moveRoP5Jigsow(game, 2000, 2000);
  assert.equal(piece.x, 511);
  assert.equal(piece.y, 257);
  assert.equal(game.drag, null);
  releaseRoP5Jigsow(game); // no drag: nothing snaps, the piece lies there
  assert.equal(piece.state, 0);
  assert.ok(game.order.includes(11));
  // near drop: 10px off home on both axes snaps home exactly (sound 43)
  const box1 = roP5JigsowPieceBox(game, piece);
  pressRoP5Jigsow(game, box1.x + 1, box1.y + 1);
  const target = roP5JigsowTargetBox(game, 11);
  moveRoP5Jigsow(game, target.x + 11, target.y + 11);
  releaseRoP5Jigsow(game);
  assert.equal(piece.state, 2);
  assert.equal(piece.x, target.x - BOARD.x);
  assert.equal(piece.y, target.y - BOARD.y);
  assert.ok(!game.order.includes(11));
  assert.ok(takeRoP5JigsowSounds(game).includes(ROP5_JIGSOW_SOUNDS.SNAP));
  assert.equal(ROP5_JIGSOW_SOUNDS.SNAP, 43);
});

test('placed alpha: state 2 -> 100 (state 3) -> 0 (state 1 locked) @0x16345c', () => {
  const game = toPlaying(makeGame());
  const id = solveTail(game);
  for (let f = 0; f < 10; f += 1) stepRoP5Jigsow(game);
  assert.equal(game.pieces[id].state, 3);
  assert.equal(game.pieces[id].alpha, 100);
  for (let f = 0; f < 10; f += 1) stepRoP5Jigsow(game);
  assert.equal(game.pieces[id].state, 1);
  assert.equal(game.pieces[id].alpha, 0);
});

test('solving all 12 pieces fires the success id 13 through states 1 -> 2 -> 4', () => {
  const game = toPlaying(makeGame());
  while (game.order.length > 0) solveTail(game);
  assert.equal(game.state, ROP5_JIGSOW_STATE.COMPLETE);
  assert.equal(game.armedId, 13); // [0xf4]=[0xec] @0x163602
  // state 1: glow 0 -> 100 over 10 frames, gate on the 11th
  for (let f = 0; f < 10; f += 1) stepRoP5Jigsow(game);
  assert.equal(game.glow, 100);
  assert.equal(game.fade, 50);
  stepRoP5Jigsow(game);
  assert.equal(game.state, ROP5_JIGSOW_STATE.SETTLE);
  assert.ok(takeRoP5JigsowSounds(game).includes(ROP5_JIGSOW_SOUNDS.COMPLETE));
  assert.equal(ROP5_JIGSOW_SOUNDS.COMPLETE, 44);
  // state 2: decay while glow > 0 (10 frames), then a 31-frame wait
  for (let f = 0; f < 10; f += 1) stepRoP5Jigsow(game);
  assert.equal(game.glow, 0);
  assert.equal(game.fade, 0);
  for (let f = 0; f < 30; f += 1) stepRoP5Jigsow(game);
  assert.equal(game.state, ROP5_JIGSOW_STATE.SETTLE);
  stepRoP5Jigsow(game);
  assert.equal(game.state, ROP5_JIGSOW_STATE.EXIT);
  // state 4: black fade 0 -> 100 over 10 frames, fire on the 11th
  for (let f = 0; f < 10; f += 1) stepRoP5Jigsow(game);
  assert.equal(game.finished, false);
  stepRoP5Jigsow(game);
  assert.equal(game.finished, true);
  assert.equal(game.fired, 13); // RunEventScript([0xf4]) @0x163b52, relative id
});

test('cancel ACT3 arms the cancel id 14, sound 45, exits through state 4', () => {
  const game = toPlaying(makeGame());
  cancelRoP5Jigsow(game);
  assert.equal(game.state, ROP5_JIGSOW_STATE.EXIT);
  assert.equal(game.armedId, 14); // [0xf4]=[0xf0] @0x163686
  assert.deepEqual(takeRoP5JigsowSounds(game), [ROP5_JIGSOW_SOUNDS.CANCEL]);
  assert.equal(ROP5_JIGSOW_SOUNDS.CANCEL, 45);
  for (let f = 0; f < 11; f += 1) stepRoP5Jigsow(game);
  assert.equal(game.finished, true);
  assert.equal(game.fired, 14);
});

test('cancel is dead after completion (ChangeState(1) disables [0xa4] @0x1635f2)', () => {
  const game = toPlaying(makeGame());
  while (game.order.length > 0) solveTail(game);
  assert.equal(game.state, ROP5_JIGSOW_STATE.COMPLETE);
  cancelRoP5Jigsow(game); // ignored: the solved puzzle still fires 13
  assert.equal(game.state, ROP5_JIGSOW_STATE.COMPLETE);
  assert.equal(game.armedId, 13);
  for (let f = 0; f < 80 && !game.finished; f += 1) stepRoP5Jigsow(game);
  assert.equal(game.fired, 13);
});

test('form geometry: board/tray/cancel from shipped set 36, centre-resolved', () => {
  const bytes = new Uint8Array(fs.readFileSync(path.join(ROOT, 'public', 'assets5', 'blobs', 'gameui.png', '1_36.bin')));
  const form = parseRoP5Form(bytes, { formIndex: 36 });
  const geom = roP5JigsowFormGeometry(form, 960, 640);
  assert.deepEqual(geom.board, { x: 200, y: 169, w: 548, h: 300 }); // Panel id3
  assert.deepEqual(geom.tray, { x: 121, y: 86, w: 710, h: 460 }); // Panel id2
  assert.deepEqual(geom.cancel, { x: 850, y: 0, w: 110, h: 110 }); // Panel id9
  const game = createRoP5Jigsow({ tables, row: 2, success: 13, cancel: 14, board: geom.board, tray: geom.tray, rand: () => 0 });
  assert.equal(game.pieceW, 137); // 548/4
  assert.equal(game.pieceH, 100); // 300/3
});

test('plan draws placed pieces before unplaced, fade last (@0x163a41)', () => {
  const fresh = planRoP5Jigsow(makeGame()); // BG dim first, intro fade last
  assert.equal(fresh.ops[0].kind, 'jigsow-dim');
  assert.equal(fresh.ops[0].alpha, 0.5); // fill alpha 0x32 @0x163156
  assert.equal(fresh.ops[fresh.ops.length - 1].kind, 'jigsow-fade');
  assert.equal(fresh.ops[fresh.ops.length - 1].alpha, 1);
  const game = toPlaying(makeGame());
  const snapped = solveTail(game);
  stepRoP5Jigsow(game); // piece alpha 0 -> 10: base stays opaque + glow pass
  const plan = planRoP5Jigsow(game);
  const pieceOps = plan.ops.filter((o) => o.kind === 'jigsow-piece');
  assert.equal(pieceOps.length, 12);
  assert.equal(pieceOps[0].id, snapped); // placed array leg first
  assert.equal(pieceOps[0].image, 943);
  assert.equal(pieceOps[0].alpha, 1); // opaque base @0x1634fe, never a fade-in
  const glow = plan.ops.find((o) => o.kind === 'jigsow-glow' && o.id === snapped);
  assert.ok(glow, 'additive glow pass present after a snap');
  assert.equal(glow.blend, 0x400); // @0x163560
  assert.equal(glow.alpha, 0.1);
  // fade is 0 while playing: the fore layer draws nothing (@0x163176)
  assert.equal(plan.ops.filter((o) => o.kind === 'jigsow-fade').length, 0);
});

test('VM: shipped block 68016 parks on minigame-jigsow (2,13,14); S01 verb fires the band block', { timeout: 120000 }, () => {
  const bytes = new Uint8Array(fs.readFileSync(path.join(ROOT, 'public', 'assets5', 'blobs', 'script000.png', 'container.bin')));
  const { streams } = rop5DecodeScript(bytes, { decompress: decompressLzmaAlone });
  const driveToJigsow = () => {
    const s = createRoP5Session({
      chunks: streams, rng: () => 0x12345678,
      // This VM-only host mounts no type-1 UI; native RunEventScript's
      // FindFormWithType(1) gate therefore takes its immediate fire leg.
      gameState: { isFormType1Open: () => false },
    });
    s.fireBlock(68016);
    for (let i = 0; i < 40; i += 1) {
      s.tick(1000 + i * 16);
      const w = s.waits();
      if (w.includes('minigame-jigsow')) return s;
      if (w.includes('text')) s.advanceText();
      else if (w.includes('fadestate')) s.resolveFadeState();
    }
    throw new Error('68016 never reached the jigsow park');
  };
  const pumpResult = (s, from) => {
    for (let i = 0; i < 8; i += 1) {
      s.tick(from + i * 16);
      if (s.state().block !== 68016) break;
    }
  };
  // success leg: relative 13 + band 68000 -> block 68013 (RunEventScript @0x150f0e)
  const ok = driveToJigsow();
  assert.deepEqual(ok.takeEvents().find((e) => e.k === 'minigame' && e.op === 240).params, { p0: 2, p1: 13, p2: 14 });
  ok.loadDefOffset(68000, false);
  ok.resolveMinigameJigsow(13);
  pumpResult(ok, 2000);
  assert.equal(ok.state().block, 68013);
  // the band add ignores the offset WRITE lock (@0x150f0e reads [state+0x20]
  // only): an op76-style locked arm still lands on 68013 (audit codex A-02)
  const locked = driveToJigsow();
  locked.loadDefOffset(68000, true);
  locked.resolveMinigameJigsow(13);
  pumpResult(locked, 2500);
  assert.equal(locked.state().block, 68013);
  // cancel leg: relative 14 -> block 68014, and a bare release never fires
  const no = driveToJigsow();
  no.loadDefOffset(68000, false);
  no.resolveMinigameJigsow(null);
  assert.equal(no.tick(3000).state, 'done'); // released with NO fire (blt @0x163b40)
  const cx = driveToJigsow();
  cx.loadDefOffset(68000, false);
  cx.resolveMinigameJigsow(14);
  pumpResult(cx, 4000);
  assert.equal(cx.state().block, 68014);
});

test('factory: createRoP5Minigame jigsow is live and input routes to it', () => {
  const game = createRoP5Minigame('jigsow', {
    tables, row: 2, success: 13, cancel: 14, board: BOARD, rand: () => 0,
  });
  assert.equal(game.kind, 'jigsow');
  assert.equal(game.image, 943);
  const byOp = createRoP5Minigame(240, {
    tables, row: 1, success: 11, cancel: 12, board: BOARD, rand: () => 0,
  });
  assert.equal(byOp.image, 453); // shipped block 27051 operands (1,11,12)
  toPlaying(game);
  const box = roP5JigsowPieceBox(game, game.pieces[0]);
  handleRoP5MinigameInput(game, { type: 'press', x: box.x + 1, y: box.y + 1 });
  assert.equal(game.drag.id, 11); // stacked: tail-first grabs the topmost
  handleRoP5MinigameInput(game, { type: 'cancel' });
  assert.equal(game.fired, null);
  assert.equal(game.state, ROP5_JIGSOW_STATE.EXIT);
});
});

test('handleRoP5EscapeKey exits only from idle top-level title and respects play/popups/inputs', () => {
  const mkEvent = (extra = {}) => {
    let prevented = false;
    return {
      event: { key: 'Escape', preventDefault() { prevented = true; }, ...extra },
      wasPrevented: () => prevented,
    };
  };

  let exits = 0;
  const idle = mkEvent();
  assert.equal(
    handleRoP5EscapeKey({
      event: idle.event,
      isHidden: false,
      isSuspended: false,
      isPlayActive: false,
      hasRouterStack: false,
      popupState: 'none',
      formId: 44,
      formState: 'open',
      onExit: () => { exits += 1; },
    }),
    'exit',
  );
  assert.equal(exits, 1);
  assert.equal(idle.wasPrevented(), true);

  let dismissed = 0;
  const withPopup = mkEvent();
  assert.equal(
    handleRoP5EscapeKey({
      event: withPopup.event,
      isHidden: false,
      isSuspended: false,
      isPlayActive: false,
      hasRouterStack: false,
      popupState: 'CostCash:slot464',
      formId: 44,
      formState: 'open',
      onDismissPopup: () => { dismissed += 1; },
      onExit: () => { exits += 1; },
    }),
    'popup-dismissed',
  );
  assert.equal(dismissed, 1);
  assert.equal(exits, 1);
  assert.equal(withPopup.wasPrevented(), true);

  for (const blocked of [
    { isPlayActive: true },
    { hasRouterStack: true },
    { isHidden: true },
    { isSuspended: true },
    { formState: 'closed' },
    { formId: 0 },
    { eventExtra: { ctrlKey: true } },
    { eventExtra: { repeat: true } },
    { eventExtra: { target: { tagName: 'INPUT' } } },
  ]) {
    const { event, wasPrevented } = mkEvent(blocked.eventExtra);
    assert.equal(
      handleRoP5EscapeKey({
        event,
        isHidden: blocked.isHidden ?? false,
        isSuspended: blocked.isSuspended ?? false,
        isPlayActive: blocked.isPlayActive ?? false,
        hasRouterStack: blocked.hasRouterStack ?? false,
        popupState: 'none',
        formId: blocked.formId ?? 44,
        formState: blocked.formState ?? 'open',
        onExit: () => { exits += 1; },
      }),
      'none',
    );
    assert.equal(exits, 1);
    assert.equal(wasPrevented(), false);
  }
});
