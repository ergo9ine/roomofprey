// RoP5 UI boot wave 2: P5-UI-07 / P5-UI-09 / P5-UI-12 / P5-UI-14.
//
// These pin the STRUCTURAL boot-side fixes:
// - P5-UI-07: 도구 > opens canonical Form 3 Inven (not the GameMenu / 2004).
// - P5-UI-09: 126002 publishes mono/printbox/goal/camera visual state and the
//   opening effect sprites stay pending while their art set loads.
// - P5-UI-12: makeRoP5ByteMeasure keeps the stroke + letter-space overhang.
// - P5-UI-14: F72 TouchSkip hidden by default (OnConstruct), opt-in press
//   state (SET_1022) and clamped bounds.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import {
  createRoP5PlayLoop,
  makeRoP5ByteMeasure,
  rop5CameraVisualState,
  rop5GoalBannerModel,
  rop5MonoFadeModel,
  rop5PrintBoxModel,
  rop5ProcReplay,
  rop5ReplayStateForChapter,
  rop5ScriptTextIndex,
  rop5StaffFormRects,
  rop5StepGoalBanner,
  rop5StepMonoFade,
  rop5StepPrintBox,
  rop5DecodeScript,
  ROP5_INTRO_FRESH_MENU,
} from '../../../src/packs/rop5/host/boot.js';
import { parseRoP5Tables } from '../../../src/packs/rop5/core/tables.js';
import {
  createRoP5InvenModel,
  handleRoP5InvenTouch,
  paintRoP5Inven,
  rop5InvenRequiredImages,
  rop5InvenRequiredSets,
} from '../../../src/packs/rop5/ui/inven.js';

import { ROP5_TALK_BUTTONS, layoutRoP5Dialogue, rop5TalkButtonRect } from '../../../src/packs/rop5/ui/dialogue.js';
import { CFL_UI_EVENT, drawCflUiForm } from '../../../src/packs/rop5/ui/cfl-ui/index.js';
import { createCflUiBackLogForm } from '../../../src/packs/rop5/ui/cfl-ui/ingame/index.js';
import { parseRoP5Form } from '../../../src/packs/rop5/ui/forms.js';
import { parseRoP5SpriteSet } from '../../../src/packs/rop5/render/sprite.js';
import {
  ROP5_BACKLOG_DIM,
  ROP5_BACKLOG_IMG,
  roP5BacklogGeometry,
} from '../../../src/packs/rop5/ui/backlog.js';
import { rop5BuildRouteModel, rop5IntroHoverRegAt, rop5TitleReplayState } from '../../../src/packs/rop5/host/title-router.js';
import { rop5IntroRbbRect } from '../../../src/packs/rop5/ui/intro-meta.js';
import {
  createRoP5Staff,
  planRoP5Staff,
  rop5StaffPressSkip,
  rop5StaffSkipRect,
  rop5StaffSkipSpriteRect,
  startRoP5Staff,
} from '../../../src/packs/rop5/render/staff.js';
import { decompressLzmaAlone } from '../../../src/platform/primitives/lzma.js';

const ROOT = path.resolve(import.meta.dirname, '..', '..', '..');
const TEXT = new TextEncoder();
const SURFACE = Object.freeze({ width: 960, height: 640 });

function fakePool(text) {
  const bytes = TEXT.encode(`${text}\0`);
  const pool = new Uint8Array(Math.max(64, bytes.length));
  pool.set(bytes);
  return pool;
}

function fakeGoalTables(text) {
  const pool = fakePool(text);
  const rows = new Uint8Array(12); // u32 pool offset 0, s16 active 0, s16 startShown 0
  return {
    pool,
    sheets: { SET_08: { count: 1, stride: 12, rows } },
  };
}

let rop5PlayFixtureCache = null;
function rop5PlayFixture() {
  if (rop5PlayFixtureCache) return rop5PlayFixtureCache;
  const script = new Uint8Array(fs.readFileSync(
    path.join(ROOT, 'public', 'assets5', 'blobs', 'script000.png', 'container.bin'),
  ));
  const { decoded, streams } = rop5DecodeScript(script, { decompress: (p) => decompressLzmaAlone(p) });
  const tables = parseRoP5Tables(new Uint8Array(fs.readFileSync(
    path.join(ROOT, 'public', 'assets5', 'blobs', 'xlsx.png', 'container.bin'),
  )));
  rop5PlayFixtureCache = { decoded, streams, tables };
  return rop5PlayFixtureCache;
}

function makeTalkPlay(extra = {}) {
  const { decoded, streams, tables } = rop5PlayFixture();
  let clock = 1000;
  const audio = {
    playAudioEvent() { /* this fixture pins the TalkS/BackLog lanes, not the mixer */ },
    tickSound() { /* the loop owns the sound run */ },
    snapshot() { return { ch: [] }; },
  };
  return createRoP5PlayLoop({
    boot: { script: { streams, decoded }, suspendedOf: () => false, ctx2dOf: () => null },
    tables,
    audio,
    surface: SURFACE,
    measure: () => 8,
    storage: null,
    now: () => (clock += 16),
    ...extra,
  });
}

function walkToTalkSText(play) {
  play.startBlock(126002);
  for (let i = 0; i < 800; i += 1) {
    const frame = play.frame();
    assert.equal(frame.refusal, null, `talk fixture refused: ${frame.refusal}`);
    if ((frame.waits ?? []).includes('text')) return frame;
    if (frame.phase === 'done') break;
  }
  assert.fail('block 126002 never reached its TalkS text wait');
}

test('P5-UI-07: itembut opens canonical Form 3 Inven and consumes every field touch', () => {
  const surface = { width: 960, height: 640 };
  const model = createRoP5InvenModel({
    itemSnapshot: {
      slots: [3, -1, 5, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1],
      imgSets: [12, -1, 14, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1],
    },
    // The Use/centre sprites paint only with the pass drawer open
    // (paintModelSprites' native gate), so seed one pass target.
    passChars: [{ charId: 0 }],
    surface,
  });
  assert.equal(model.open, true);
  assert.equal(model.formId, 3);
  assert.equal(model.count, 2);
  assert.equal(model.items[0].slot, 0);
  assert.equal(model.items[1].slot, 2);
  assert.equal(model.rects.cancelButton.x + model.rects.cancelButton.w <= surface.width, true);
  assert.deepEqual([...rop5InvenRequiredSets(model)], [230]);
  assert.deepEqual(rop5InvenRequiredImages(model), [
    { setNo: 12, imgNo: 0 },
    { setNo: 14, imgNo: 0 },
  ]);

  const paintedTexts = [];
  const drawnImages = [];
  const paintCtx = {
    font: '', fillStyle: '', textBaseline: '',
    save() { /* paint stub */ },
    restore() { /* paint stub */ },
    translate() { /* paint stub */ },
    scale() { /* paint stub */ },
    rotate() { /* paint stub */ },
    drawImage(...args) { drawnImages.push(args); },
    fillText(text) { paintedTexts.push(String(text)); },
    measureText(text) { return { width: String(text).length * 10 }; },
  };
  const parsedSet = (setNo) => {
    void setNo;
    return {
      frames: Array.from({ length: 32 }, (_, d) => ({
        parts: [{ image: d, dx: 0, dy: 0, link: 0, flip: 0 }],
        linkIdx: 0,
      })),
      links: [{ flags: 0 }],
      spriteDatas: Array.from({ length: 32 }, (_, d) => ({
        cuts: [{ frame: d, dx: 0, dy: 0, link: 0 }],
      })),
      datas: null,
    };
  };
  const beltImageCalls = [];
  const liveAssets = {
    spriteSet: (setNo) => parsedSet(setNo),
    spriteImage: (setNo, image) => ({ tag: `set${setNo}:${image}`, width: 8, height: 8 }),
    imageSize: () => ({ w: 8, h: 8 }),
    // Belt slot indicators are raw IMG_230 images (DrawItemBelt), not sprite
    // cuts: the selected slot draws 230:3 and every other belt slot
    // draws 230:4 (the native empty-bag frame carries the selected
    // marker plus fourteen 230:4 markers) via imageAt.
    imageAt: (setNo, imgNo) => {
      beltImageCalls.push([setNo, imgNo]);
      return { drawable: { tag: `img${setNo}:${imgNo}`, width: 8, height: 8 }, w: 8, h: 8 };
    },
  };
  assert.ok(paintRoP5Inven(paintCtx, model, liveAssets, {}) > 0, 'Form 3 native sprites paint');
  const tags = drawnImages.map((args) => args[0]?.tag);
  assert.ok(tags.includes('set230:10'), 'native UseButton sprite SET_230:10 paints (not SET_230:4)');
  assert.ok(!tags.includes('set230:4'), 'belt occupied indicator is raw IMG_230:4, never sprite SET_230:4');
  assert.ok(tags.includes('img230:3'), 'selected belt slot paints raw IMG_230:3');
  assert.ok(tags.includes('img230:4'), 'non-selected belt slots paint raw IMG_230:4');
  assert.ok(beltImageCalls.some(([s, i]) => s === 230 && i === 3), 'imageAt(230,3) requested');
  assert.ok(beltImageCalls.some(([s, i]) => s === 230 && i === 4), 'imageAt(230,4) requested');
  assert.ok(!paintedTexts.includes('사용'), 'baked UseButton label is not duplicated as canvas text');

  // Pressed centre panel swaps to SET_230:9 while UseButton stays SET_230:10.
  drawnImages.length = 0;
  assert.ok(paintRoP5Inven(paintCtx, model, liveAssets, { pressedId: 'center' }) > 0);
  const pressedTags = drawnImages.map((args) => args[0]?.tag);
  assert.ok(pressedTags.includes('set230:9'), 'pressed centre panel paints SET_230:9');
  assert.ok(pressedTags.includes('set230:10'), 'UseButton remains SET_230:10 while centre is pressed');

  const headlessTexts = [];
  const headlessCtx = {
    ...paintCtx,
    drawImage() { /* no sprite sets mounted in this headless pin */ },
    fillText(text) { headlessTexts.push(String(text)); },
  };
  assert.equal(paintRoP5Inven(headlessCtx, model, null, {}), 0,
    'Form 3 has no synthetic grid fallback: headless paints nothing (silent skip)');
  assert.ok(!headlessTexts.includes('사용'), 'headless fallback does not paint a synthetic Use label');

  const tap = (m, rect) => {
    const press = handleRoP5InvenTouch(m, { phase: 'press', x: rect.x + 2, y: rect.y + 2, seq: 1 }, null);
    assert.equal(press.handled, true);
    assert.equal(press.blocked, true, 'field dispatch is gated while Form 3 is up');
    return handleRoP5InvenTouch(m, { phase: 'release', x: rect.x + 2, y: rect.y + 2, seq: 2 }, press.captured);
  };

  const close = model.rects.cancelButton;
  const press = handleRoP5InvenTouch(model, { phase: 'press', x: close.x + 2, y: close.y + 2, seq: 1 }, null);
  assert.equal(press.captured, 'cancelButton');
  const release = handleRoP5InvenTouch(model, { phase: 'release', x: close.x + 2, y: close.y + 2, seq: 2 }, press.captured);
  assert.equal(release.action, 'cancel');
  assert.equal(release.close, true);
  assert.equal(release.handled, true);

  const next = tap(model, model.rects.RArrow);
  assert.equal(next.action, 'select');
  assert.equal(next.selected, 1);
  assert.equal(next.close, false);
  const back = tap(next.model, next.model.rects.LArrow);
  assert.equal(back.action, 'select');
  assert.equal(back.selected, 0);

  // A release far outside Form 3 is still consumed — it can never become
  // a field hotspot (the 2004 misfire).
  const outside = handleRoP5InvenTouch(model, { phase: 'release', x: 5, y: 185, seq: 3 }, null);
  assert.equal(outside.handled, true);
  assert.equal(outside.blocked, true);
  assert.equal(outside.close, false);

  const empty = createRoP5InvenModel({
    itemSnapshot: { slots: new Array(15).fill(-1), imgSets: new Array(15).fill(-1) },
    surface,
  });
  assert.equal(empty.open, false);
  assert.equal(empty.count, 0);
  assert.equal(empty.reason, 'no-item');
});

test('P5-UI-09: block 126002 publishes the mono warning visual state, not a blank frame', async () => {
  const bytes = new Uint8Array(fs.readFileSync(path.join(ROOT, 'public', 'assets5', 'blobs', 'script000.png', 'container.bin')));
  const { decoded } = rop5DecodeScript(bytes, { decompress: (p) => decompressLzmaAlone(p) });
  const index = rop5ScriptTextIndex(decoded);
  const block = decoded.chunks.flatMap((c) => c.blocks).find((b) => b.id === 126002);
  assert.ok(block, 'block 126002 decoded');
  const monoCmd = block.commands.find((c) => c.op === 74);
  assert.ok(monoCmd, 'op74 SetMonoOnceFade2 decoded');

  const mono = rop5MonoFadeModel({
    op: 74,
    block: 126002,
    mode: 2,
    args: monoCmd.args.argv.map((a) => a.raw),
  }, index);
  assert.equal(mono.text, '본 게임의 내용은 \x072픽션\x0B입니다.');
  assert.equal(mono.active, true);
  assert.equal(mono.inTicks, 20);
  assert.equal(mono.holdTicks, 80);
  assert.equal(mono.outTicks, 20);
  assert.equal(mono.totalTicks, 120, 'the fade is synchronized to 120 drawn frames, never step 0');
  assert.equal(mono.alphaPct, 0);

  let state = mono;
  for (let i = 0; i < 20; i += 1) state = rop5StepMonoFade(state);
  assert.equal(state.alphaPct, 100, 'fade-in completes at 20 frames');
  for (let i = 0; i < 80; i += 1) state = rop5StepMonoFade(state);
  assert.equal(state.alphaPct, 100, 'hold keeps the caption visible');
  for (let i = 0; i < 19; i += 1) state = rop5StepMonoFade(state);
  assert.ok(state.alphaPct > 0 && state.alphaPct < 100, 'fade-out is still visible');
  assert.equal(rop5StepMonoFade(state), null, 'the motion ends after its own clock');

  const printBox = rop5PrintBoxModel(true, { width: 960, height: 640 });
  assert.equal(printBox.show, true);
  assert.ok(printBox.box.w > 0 && printBox.box.h > 0);
  assert.equal(rop5StepPrintBox(printBox).ticks, 1);
  assert.equal(rop5StepPrintBox(null), null);

  const goal = rop5GoalBannerModel(fakeGoalTables('공사현장에서 나가라'), { idx: 0, kind: 'big', startShown: 90 });
  assert.equal(goal.text, '공사현장에서 나가라');
  assert.equal(goal.kind, 'big');
  assert.ok(goal.duration >= 30);
  assert.equal(rop5StepGoalBanner(goal).ticks, 1);

  const camera = rop5CameraVisualState({ op: 90, args: [14, 1, 5] }, 'field');
  assert.equal(camera.op, 90);
  assert.deepEqual(camera.args, [14, 1, 5]);
  assert.equal(camera.withheld, false);
});

test('P5-UI-09: mono parks on a live surface and resolves headless inside the seams.json budget', () => {
  const scriptPath = path.join(ROOT, 'public', 'assets5', 'blobs', 'script000.png', 'container.bin');
  const xlsxPath = path.join(ROOT, 'public', 'assets5', 'blobs', 'xlsx.png', 'container.bin');
  const { decoded, streams } = rop5DecodeScript(new Uint8Array(fs.readFileSync(scriptPath)), {
    decompress: (p) => decompressLzmaAlone(p),
  });
  const tables = parseRoP5Tables(new Uint8Array(fs.readFileSync(xlsxPath)));
  const block = decoded.chunks.flatMap((c) => c.blocks).find((b) => b.id === 126002);
  assert.ok(block, 'block 126002 decoded');
  const monoCmd = block.commands.find((c) => c.op === 74);
  assert.ok(monoCmd, 'op74 SetMonoOnceFade2 decoded');
  const mono = rop5MonoFadeModel({
    op: 74,
    block: 126002,
    mode: 2,
    args: monoCmd.args.argv.map((a) => a.raw),
  }, rop5ScriptTextIndex(decoded));

  const audio = {
    playAudioEvent() { /* this walk pins the frame cadence, not the mixer */ },
    tickSound() { /* the loop owns the sound run; nothing to tick here */ },
    snapshot() { return { ch: [] }; },
  };
  const ctx2d = {
    font: '', fillStyle: '#000', strokeStyle: '#000', globalAlpha: 1, lineWidth: 1,
    save() { /* paint stub */ },
    restore() { /* paint stub */ },
    translate() { /* paint stub */ },
    beginPath() { /* paint stub */ },
    rect() { /* paint stub */ },
    clip() { /* paint stub */ },
    fillRect() { /* paint stub */ },
    drawImage() { /* paint stub */ },
    fillText() { /* paint stub */ },
    strokeText() { /* paint stub */ },
    measureText(text) { return { width: text.length * 7 }; },
  };
  const makeLoop = (surface) => {
    let clock = 1000;
    const boot = {
      script: { streams, decoded },
      suspendedOf: () => false,
      ctx2dOf: () => (surface === 'ctx2d' ? ctx2d : null),
    };
    return createRoP5PlayLoop({
      boot,
      tables,
      audio,
      surface: { width: 960, height: 640 },
      measure: () => 8,
      storage: null,
      now: () => (clock += 16),
      art: surface === 'art' ? {
        loadSetBytes: () => undefined,
        loadImage: () => null,
        createDrawable: () => null,
      } : null,
    });
  };

  // A live visual surface (art mount or ctx2d) must DRAWN-park on the fade
  // and release on its own clock, never on step 0.
  const parkedFrames = (loop) => {
    loop.startBlock(126002);
    for (let i = 0; i < 600; i += 1) {
      const f = loop.frame();
      assert.equal(f.refusal, null, `mono walk refused: ${f.refusal}`);
      if (f.waits.includes('mono')) {
        let parked = 1;
        while (loop.frame().waits.includes('mono')) parked += 1;
        return parked;
      }
    }
    return null;
  };
  for (const surface of ['art', 'ctx2d']) {
    const parked = parkedFrames(makeLoop(surface));
    assert.ok(parked !== null, `${surface}: the mono wait never parked`);
    assert.ok(parked >= mono.totalTicks - 1 && parked <= mono.totalTicks + 2,
      `${surface}: the mono park held ${parked} frames, expected the ${mono.totalTicks}-frame fade`);
  }

  // Headless (art: null and no ctx2d): no surface can draw the ramp, so the
  // wait resolves in the pump — the roP5EffDelayReady `!mount` contract. The
  // same real block must finish inside its frozen seams.json frame budget.
  const seam = JSON.parse(fs.readFileSync(
    path.join(ROOT, 'tests', 'fixtures', 'rop5-vm', 'seams.json'), 'utf8',
  )).records.find((r) => r.block === 126002);
  assert.ok(seam && Number.isInteger(seam.frames), 'seams.json pins 126002 frames');
  const headless = makeLoop(null);
  headless.startBlock(126002);
  let monoFrames = 0;
  let done = false;
  for (let i = 0; i < seam.frames + 50; i += 1) {
    const f = headless.frame();
    assert.equal(f.refusal, null, `headless mono walk refused: ${f.refusal}`);
    if (f.waits.includes('mono')) monoFrames += 1;
    if (f.waits.includes('text')) {
      headless.handleTouch({ seq: 1, kind: 'touch', phase: 'press', x: 500, y: 300 });
      const a = headless.handleTouch({ seq: 2, kind: 'touch', phase: 'release', x: 500, y: 300 });
      if (a.verb === 'reveal-skip') {
        headless.frame();
        headless.handleTouch({ seq: 3, kind: 'touch', phase: 'press', x: 500, y: 300 });
        headless.handleTouch({ seq: 4, kind: 'touch', phase: 'release', x: 500, y: 300 });
      }
    }
    if (f.phase === 'done') { done = true; break; }
  }
  assert.equal(done, true, `headless mono must finish within the seams.json budget (${seam.frames})`);
  assert.equal(monoFrames, 3, 'each headless mono resolves on its mount frame (never parked)');
});

test('P5-UI-12: byte measure keeps ceil + stroke + letter-space overhang and Korean breaks', () => {
  const ctx = { font: '', measureText: () => ({ width: 10.4 }) };
  const measure = makeRoP5ByteMeasure(ctx, { height: 14, family: 'RoP5Yba', letterSpace: 1 }, null, () => {
    throw new Error('unexpected fallback');
  });
  const one = TEXT.encode('가');
  assert.equal(measure(one, 0, one.length), 13, 'ceil(10.4)=11 + letterSpace 1 + outline pad 1');

  const line = TEXT.encode('가나다라마');
  const layout = layoutRoP5Dialogue(line, { maxWidth: 52, measure });
  assert.deepEqual(layout.lines.map((l) => l.end - l.start), [12, 3], '4 Korean glyphs fit, the 5th wraps');
  assert.deepEqual(layout.lines.map((l) => l.width), [52, 13]);
});

test('P5-UI-14: F72 TouchSkip native SET_1022 press state and clamped bounds', () => {
  assert.deepEqual({ ...rop5StaffFormRects(960, 640).touchSkip }, { x: 844, y: 592, w: 116, h: 48 });
  assert.deepEqual({ ...rop5StaffFormRects(100, 80).touchSkip }, { ...rop5StaffSkipRect(100, 80) });

  const tables = {
    pool: fakePool('스태프롤 테스트'),
    sheets: {
      SET_38: {
        count: 1,
        stride: 4,
        rows: new Uint8Array(4), // u32 pool offset 0
      },
    },
  };
  // Default: cFormStaffroll::OnConstruct @0x13e302 keeps pnlTouchSkip
  // hidden (reg 6 inside its 0x8000 parent); only an explicit opt-in shows it.
  let staff = createRoP5Staff(tables, { viewW: 960, viewH: 640, rowHeight: () => 20 });
  assert.equal(staff.skipShown, false, 'OnConstruct keeps pnlTouchSkip hidden by default');
  staff = startRoP5Staff(staff);
  assert.equal(staff.skipShown, false, 'default startRoP5Staff leaves TouchSkip hidden');
  assert.equal(staff.skipPressed, false);
  assert.ok(!planRoP5Staff(staff, 960, 640).ops.some((op) => op.kind === 'staffSkip'),
    'hidden TouchSkip is never planned by default');

  // Opt-in: { touchSkip: true } shows the Form 72 panel for press/bounds.
  staff = createRoP5Staff(tables, { viewW: 960, viewH: 640, rowHeight: () => 20, touchSkip: true });
  assert.equal(staff.skipShown, true, '{ touchSkip: true } opts into the Form 72 panel');
  staff = startRoP5Staff(staff);
  assert.equal(staff.skipShown, true, 'opted-in staff keeps TouchSkip shown after start');
  assert.equal(staff.skipPressed, false);

  staff = rop5StaffPressSkip(staff, true);
  assert.equal(staff.skipPressed, true, 'ChangeMotSpr press sprite @0x145bf4');
  assert.equal(staff.skipShown, true);

  const plan = planRoP5Staff(staff, 960, 640);
  const skip = plan.ops.find((op) => op.kind === 'staffSkip');
  assert.ok(skip, 'TouchSkip is planned as a form panel, not a roll row');
  assert.equal(skip.reg, 5);
  assert.equal(skip.panel, 'pnlTouchSkip');
  assert.equal(skip.pressed, true);
  assert.equal(skip.artHidden, false, 'SET_1022:3 is visible by default (iw=0x1)');
  assert.deepEqual({ ...skip.rect }, { ...rop5StaffSkipRect(960, 640) });
  assert.deepEqual({ ...skip.rect }, { x: 844, y: 592, w: 116, h: 48 });
  assert.deepEqual({ ...skip.spriteRect }, { ...rop5StaffSkipSpriteRect(960, 640) });
  assert.deepEqual({ ...skip.spriteRect }, { x: 844, y: 583, w: 116, h: 49 });
  assert.deepEqual({ ...skip.sprite }, { setNo: 1022, dataIdx: 1, cutIdx: 0 }, 'pressed SET_1022:1 sprite');

  const released = rop5StaffPressSkip(staff, false);
  assert.equal(released.skipPressed, false);
  const idle = planRoP5Staff(released, 960, 640).ops.find((op) => op.kind === 'staffSkip');
  assert.equal(idle.pressed, false);
  assert.deepEqual({ ...idle.sprite }, { setNo: 1022, dataIdx: 3, cutIdx: 0 }, 'idle SET_1022:3 sprite');
});

test('P5-UI-25: Intro RBB hover resolves only live regs inside the native touch rows', () => {
  const calls = [{ reg: 78 }, { reg: 80 }];
  const b1 = rop5IntroRbbRect(1, 'touch', SURFACE);
  const b2 = rop5IntroRbbRect(2, 'touch', SURFACE);
  assert.equal(rop5IntroHoverRegAt(calls, b1.x + 2, b1.y + 2, SURFACE), 78);
  assert.equal(rop5IntroHoverRegAt(calls, b2.x + 2, b2.y + 2, SURFACE), 80);
  assert.equal(rop5IntroHoverRegAt(calls, 10, 10, SURFACE), null, 'outside the buttons');
  assert.equal(rop5IntroHoverRegAt([{ reg: 78 }], b2.x + 2, b2.y + 2, SURFACE), null,
    'a hidden Btn2 can never hover');
  assert.equal(rop5IntroHoverRegAt([], b1.x + 2, b1.y + 2, SURFACE), null,
    'no live draw-list calls = no hover');
});

test('P5-UI-15: BACK pill paints below y=638 while the native hitboxes stay 880/56x76/alpha80', () => {
  const geom = roP5BacklogGeometry(960, 640);
  assert.deepEqual({ ...geom.back }, { x: 0, y: 582, w: 880, h: 58 }, '880px BACK hitbox untouched');
  assert.equal(ROP5_BACKLOG_DIM.alpha, 80, 'alpha=80 dim untouched');
  assert.deepEqual(
    { w: ROP5_BACKLOG_IMG.voice.w * 2, h: ROP5_BACKLOG_IMG.voice.h * 2 },
    { w: 56, h: 76 },
    '2x 56x76 voice hitbox untouched',
  );

  const parsed9 = parseRoP5Form(
    new Uint8Array(fs.readFileSync(path.join(ROOT, 'public', 'assets5', 'blobs', 'gameui.png', '1_8.bin'))),
    { formIndex: 8 },
  );
  const spr15 = parseRoP5SpriteSet(
    new Uint8Array(fs.readFileSync(path.join(ROOT, 'public', 'assets5', 'blobs', 'sprite.png', '1_15.bin'))),
    15,
    { allowTrailing: true },
  );
  const adapter = createCflUiBackLogForm(parsed9, { surface: SURFACE, entries: [] });
  adapter.form.controlByReg(14).fireEvent(CFL_UI_EVENT.SPRITE_END, {});
  const trace = [];
  const stubAssets = {
    spriteSet: (setNo) => (setNo === 15 ? spr15 : null),
    spriteImage: (_setNo, imgNo) => (imgNo === 2 ? { width: 169, height: 36 } : { width: 26, height: 167 }),
    imageAt: () => null,
  };
  const stubCtx = {
    save() {}, restore() {}, beginPath() {}, rect() {}, clip() {},
    fillRect() {}, drawImage() {}, translate() {}, scale() {}, rotate() {},
    fillStyle: '', globalAlpha: 1, globalCompositeOperation: 'source-over',
  };
  drawCflUiForm(stubCtx, adapter.form, stubAssets, { traceSink: (op) => trace.push(op) });
  assert.equal(trace[0].kind, 'rect');
  assert.equal(trace[0].alpha, 204, 'alpha=80 dim emitted as 204/255');
  const backOp = trace.find((op) => op.kind === 'sprite' && op.setNo === 15 && op.dataIdx === 6);
  assert.ok(backOp, 'BACK title rest sprite 15:6 is emitted');
  assert.deepEqual(backOp.clip, [393, 602, 175, 38], 'title clip rests flush at y=640');
  assert.equal(backOp.clip[1] + backOp.clip[3], 640, 'clip bottom flush with 640');
  assert.ok(backOp.y + backOp.h > 638 && backOp.y + backOp.h <= 640,
    `BACK sprite bottom ${backOp.y + backOp.h} paints below 638 and flush to 640`);
});

test('P5-UI-11: TalkS corner press is tracked across move/release/cancel and published on sceneView', () => {
  const play = makeTalkPlay();
  walkToTalkSText(play);
  const view = play.sceneView();
  assert.ok(view.print, 'TalkS text is mounted');
  assert.ok(view.talkChrome.some((op) => op.role === 'talk-skip'), 'TalkS corner chrome is planned');

  const idleAuto = view.talkChrome.find((op) => op.role === 'talk-auto');
  assert.deepEqual(idleAuto.sprite, { setNo: 5, dataIdx: ROP5_TALK_BUTTONS.auto.rest.dataIdx, cutIdx: 0 },
    'idle TalkS control uses its native SET_5 rest sprite');
  const auto = rop5TalkButtonRect('auto', SURFACE);
  play.handleTouch({ kind: 'touch', phase: 'press', seq: 1, x: auto.x + 2, y: auto.y + 2 });
  assert.equal(play.sceneView().pressedTalkBtn, 'auto', 'press captures auto');
  const held = play.sceneView();
  const heldAuto = held.talkChrome.find((op) => op.role === 'talk-auto');
  assert.ok(heldAuto, 'the held control stays a native sprite op');
  assert.deepEqual(heldAuto.sprite,
    { setNo: 5, dataIdx: ROP5_TALK_BUTTONS.auto.pressed.dataIdx, cutIdx: 0 },
    'the pressed SET_5 sprite pair is used while held');
  assert.equal(held.talkChrome.some((op) => String(op.role).startsWith('talk-press-')), false,
    'no synthetic talk-press tint/ring op is emitted');
  assert.equal(held.talkChrome.some((op) => op.kind === 'rect' || op.ring), false,
    'held chrome stays sprite-only');
  play.handleTouch({ kind: 'touch', phase: 'moved', seq: 2, x: 10, y: 10 });
  assert.equal(play.sceneView().pressedTalkBtn, null, 'leaving the control clears the highlight');
  play.handleTouch({ kind: 'touch', phase: 'moved', seq: 3, x: auto.x + 2, y: auto.y + 2 });
  assert.equal(play.sceneView().pressedTalkBtn, 'auto', 're-entering the captured control restores it');
  play.handleTouch({ kind: 'touch', phase: 'release', seq: 4, x: auto.x + 2, y: auto.y + 2 });
  assert.equal(play.sceneView().pressedTalkBtn, null, 'release clears the press');

  play.handleTouch({ kind: 'touch', phase: 'press', seq: 5, x: auto.x + 2, y: auto.y + 2 });
  assert.equal(play.sceneView().pressedTalkBtn, 'auto');
  play.handleTouch({ kind: 'touch', phase: 'cancelled', seq: 6 });
  assert.equal(play.sceneView().pressedTalkBtn, null, 'cancel clears the press');
});

test('P5-UI-15: BackLog suppresses the TalkS overlay and closes through its native BackBtn', () => {
  const play = makeTalkPlay();
  walkToTalkSText(play);
  const before = play.sceneView();
  assert.ok(before.talkChrome.length > 0, 'TalkS chrome paints before the log opens');

  const log = rop5TalkButtonRect('backlog', SURFACE);
  play.handleTouch({ kind: 'touch', phase: 'press', seq: 10, x: log.x + 2, y: log.y + 2 });
  const opened = play.handleTouch({ kind: 'touch', phase: 'release', seq: 11, x: log.x + 2, y: log.y + 2 });
  assert.equal(play.backlogOpenOf(), true, `BackLog opened (${opened.verb})`);

  const covered = play.sceneView();
  assert.equal(covered.print, null, 'TalkS text is suppressed behind the log');
  assert.equal(covered.marker, null, 'the advance marker is suppressed too');
  assert.equal(covered.talkChrome.length, 0, '자동/지난글/건너뛰기 chrome is suppressed behind the log');

  for (let i = 0; i < 20; i += 1) play.frame(); // let the native appear sprites finish (title=13 ticks)
  assert.equal(play.closeBacklog('test'), true);
  assert.equal(play.backlogOpenOf(), false);
  const restored = play.sceneView();
  assert.ok(restored.print, 'the same line returns after the log closes');
  assert.ok(restored.talkChrome.some((op) => op.role === 'talk-skip'), 'TalkS chrome returns after close');
});

test('P5-UI-10: the router stack paints above the BackLog layer', () => {
  const source = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop5', 'host', 'boot.js'), 'utf8');
  const start = source.indexOf('function paintSceneFrame');
  const end = source.indexOf('function stepCutInAndCloseup', start);
  assert.ok(start >= 0 && end > start);
  const block = source.slice(start, end);
  const backlog = block.indexOf('backlogPaint(ctx2d, assets)');
  const router = block.indexOf('paintRoP5RouterStack(ctx2d, router, assets');
  assert.ok(backlog >= 0, 'backlogPaint is in the scene painter');
  assert.ok(router >= 0, 'paintRoP5RouterStack is in the scene painter');
  assert.ok(backlog < router, 'BackLog paints first; router modals paint on top');
});

test('P5-UI-10: a router modal above BackLog owns touches and clears TalkS press capture', () => {
  const stack = [];
  const router = {
    stackOf: () => stack,
    open(screen) { stack.push({ screen, formId: 4 }); return { opened: true }; },
    press() { return { handled: true, frame: 'gameMenu', panel: 'GameMenuBG' }; },
    vmVerbs: () => [],
    drainLog: () => [],
    tick: () => [],
  };
  const play = makeTalkPlay({ router });
  walkToTalkSText(play);
  const auto = rop5TalkButtonRect('auto', SURFACE);
  play.handleTouch({ kind: 'touch', phase: 'press', seq: 1, x: auto.x + 2, y: auto.y + 2 });
  assert.equal(play.sceneView().pressedTalkBtn, 'auto');
  play.handleTouch({ kind: 'touch', phase: 'release', seq: 2, x: auto.x + 2, y: auto.y + 2 });
  assert.equal(play.sceneView().pressedTalkBtn, null);

  const log = rop5TalkButtonRect('backlog', SURFACE);
  play.handleTouch({ kind: 'touch', phase: 'press', seq: 3, x: log.x + 2, y: log.y + 2 });
  play.handleTouch({ kind: 'touch', phase: 'release', seq: 4, x: log.x + 2, y: log.y + 2 });
  assert.equal(play.backlogOpenOf(), true);

  const menu = play.openGameMenu({ via: 'host' });
  assert.equal(menu.status, 'router-open');
  const modalTap = play.handleTouch({ kind: 'touch', phase: 'press', seq: 5, x: auto.x + 2, y: auto.y + 2 });
  assert.equal(modalTap.status, 'router', 'router modal on top of BackLog receives the touch');
  assert.equal(play.sceneView().pressedTalkBtn, null, 'TalkS press does not activate under open modal');
});

test('m2-p5: replay rows derive from the staged SET_32 chapter row (never UNKNOWN)', () => {
  const { tables } = rop5PlayFixture();
  const state0 = rop5ReplayStateForChapter(tables, 0);
  assert.ok(state0, 'chapter 0 row resolves');
  assert.equal(state0.chapter, 0);
  assert.equal(state0.chA, 150, 'chA is the SUBCHAPTER s16@+0xa film id of chapter 0');
  assert.equal(state0.chB, 150);
  const state1 = rop5TitleReplayState(tables, { curChapter: 1 });
  assert.equal(state1.chapter, 1);
  assert.equal(state1.chA, 151);
  assert.equal(rop5ReplayStateForChapter(null, 0), null, 'no tables -> null, never invented');

  const run = rop5ProcReplay({ ...ROP5_INTRO_FRESH_MENU, h256: 7 }, { ...state0, periodMs: 5000, startMs: 1000, nowMs: 3000 });
  assert.equal(run.leg, 'run');
  assert.equal(run.chA, 150);
  assert.equal(run.chB, 150);
  assert.equal(run.remainMs, 3000);
});

test('wave6b1: rop5BuildRouteModel carries the Form 43 corner badge counts', () => {
  const { tables } = rop5PlayFixture();
  // Oracle `routemap_hub_keys99plus` seeding: collData unlocked iff
  // idx < 64 && idx % 4 !== 3 on every kind (192 gained rows, of which
  // 6 SET_18 dummy rows with groupId < 0 never count as unread), and
  // extra entries idx < 16 on every extra kind (64 gained rows).
  const seeded = (_kind, idx) => (idx < 64 && idx % 4 !== 3 ? 1 : 0);
  const model = rop5BuildRouteModel(tables, {
    curChapter: 0,
    collectionOf: seeded,
    extraOf: (kind, idx) => (idx < 16 ? 1 : 0),
  });
  assert.ok(model, 'seeded route model builds');
  assert.equal(model.collectionCount, 186, 'collection badge: 192 gained minus 6 SET_18 dummy rows');
  assert.equal(model.extraCount, 64, 'extra badge: 16 gained rows x 4 extra kinds');
  assert.ok(model.nodes.length > 0, 'nodes still build alongside the badge counts');

  const plain = rop5BuildRouteModel(tables);
  assert.equal(plain.collectionCount, undefined, 'no collection lane -> no badge count invented');
  assert.equal(plain.extraCount, undefined, 'no extra lane -> no badge count invented');
});
