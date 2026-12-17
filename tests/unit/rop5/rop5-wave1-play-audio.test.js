// RoP5 wave-1 play/audio wiring: op195 effdelay hold, voice bleed-over +
// replay, op127 obj pending poll, canonical Form 3 equip, op254/257 gates,
// and finite audio loops.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import {
  createRoP5PlayLoop,
  rop5DecodeScript,
  rop5CreateEffState,
  rop5StepEffState,
  rop5ClearEffOnDelay,
  rop5EffViewSprites,
  rop5DeleteEffSlots,
  rop5ApplyFixedEff,
  rop5ObjEventPatch,
  rop5ObjSettledPatch,
  rop5FieldDragStep,
  rop5StepTalkChars,
} from '../../../src/packs/rop5/host/boot.js';
import {
  rop5PlayKeyProcPrint,
  rop5PlayOpenInvenDrawer,
  rop5PlayCloseInvenDrawer,
  rop5PlayInvenTouch,
  rop5PlayFieldDragBegin,
  rop5PlayFieldDragMoved,
  rop5PlayHudLiveProps,
} from '../../../src/packs/rop5/host/boot-play-input.js';
import {
  rop5PlayApplyEvent,
  rop5PlayApplyObjMediaEvent,
} from '../../../src/packs/rop5/host/boot-play-events.js';
import { createRoP5Item, createRoP5Session } from '../../../src/packs/rop5/core/vm.js';
import { pollObjEvent127 } from '../../../src/packs/rop5/core/vm-session.js';
import { stepRoP5FieldView, rop5FieldObjEventPending } from '../../../src/packs/rop5/render/field.js';
import { createRoP5Audio, audioHandle } from '../../../src/packs/rop5/core/audio.js';
import { rop5TalkVoiceRect } from '../../../src/packs/rop5/ui/dialogue.js';
import { parseRoP5Tables } from '../../../src/packs/rop5/core/tables.js';
import { decompressLzmaAlone } from '../../../src/platform/primitives/lzma.js';

const ROOT = path.resolve(import.meta.dirname, '..', '..', '..');
const SURFACE = Object.freeze({ width: 960, height: 640 });

// --- op195 ProcEffDelay: loop-0 slots hold the final cut -------------------
test('wave1-play: op195 never deletes loop-0 eff slots; final cut holds until op191', () => {
  const effState = rop5CreateEffState();
  effState.slots[0] = {
    slot: 0, id: 155, setNo: 5, motNo: 0, loop: 0, x: 480, y: 320,
    fade: 0, fadeDir: null, alpha: 100, cutIdx: 0, tick: 0, done: false,
  };
  const mount = {
    cutData: () => ({ cuts: [{ duration: 0 }, { duration: 0 }, { duration: 0 }], cutCount: 3 }),
    parsed: () => ({}),
    requestSet() { /* recorded by the caller in other tests */ },
  };
  for (let i = 0; i < 3; i += 1) rop5StepEffState(effState, mount);
  const held = effState.slots[0];
  assert.ok(held, 'loop-0 slot survives its own wrap');
  assert.equal(held.cutIdx, 2, 'clamped to the final cut, never wrapped to frame 0');
  assert.equal(held.done, true);

  rop5ClearEffOnDelay(effState, mount);
  assert.ok(effState.slots[0], 'ProcEffDelay must not clear a loop-0 slot');

  const ops = rop5EffViewSprites(effState);
  const sprite = ops.find((op) => op.sprite?.setNo === 5);
  assert.ok(sprite, 'held effsprite still paints');
  assert.equal(sprite.alpha, 100, 'sprite op carries the slot alpha');
  assert.equal(sprite.sprite.cutIdx, 2, 'final cut held visually (no black gap)');

  // Pinned fixed effsprites (op192) also survive effdelay, then free by id.
  rop5ApplyFixedEff(effState, { op: 192, args: [230, 0, 1, 1, 10, 20] }, mount);
  assert.ok(effState.fixSlots[1], 'op192 pins a fixed effsprite');
  assert.ok(rop5EffViewSprites(effState).some((op) => op.stage === 'fixedEff'));
  rop5ClearEffOnDelay(effState, mount);
  assert.ok(effState.fixSlots[1], 'effdelay never clears fixed slots');

  // op191 DelEffSprite @0x140fc4 (rop5DeleteEffSlots) removes only the
  // loop slots[0..2]; pinned fixSlots are never touched by it.
  rop5DeleteEffSlots(effState, { op: 191, args: [155, 0] });
  assert.equal(effState.slots[0], null, 'op191 (id 155, fade 0) clears the held slot');
  assert.equal(effState.fixSlots[1]?.id, 230, 'op191 leaves fixSlots[1] intact');
  // An op191 addressed at the fixed sprite's id/setNo still cannot free it.
  rop5DeleteEffSlots(effState, { op: 191, args: [230, 0] });
  assert.equal(effState.fixSlots[1]?.id, 230, 'op191 never deletes fixSlots, even by id/setNo');
  // id -1 clears every loop slot at fade 0, still preserving fixSlots.
  effState.slots[1] = {
    slot: 1, id: 156, setNo: 6, motNo: 0, loop: 1, x: 0, y: 0,
    fade: 0, fadeDir: null, alpha: 100, cutIdx: 0, tick: 0, done: false,
  };
  effState.slots[2] = {
    slot: 2, id: 157, setNo: 7, motNo: 0, loop: 1, x: 0, y: 0,
    fade: 0, fadeDir: null, alpha: 100, cutIdx: 0, tick: 0, done: false,
  };
  rop5DeleteEffSlots(effState, { op: 191, args: [-1, 0] });
  assert.deepEqual(effState.slots, [null, null, null], 'op191 clears slots[0..2]');
  assert.equal(effState.fixSlots[1]?.id, 230, 'fixSlots survive the full op191 sweep');
  // op192 only pins the fixed slot (asserted above); op193 FreeFixedEffSpr
  // (rop5ApplyFixedEff) is what deletes fixSlots[1], by id/setNo (230).
  rop5ApplyFixedEff(effState, { op: 193, args: [230] }, mount);
  assert.equal(effState.fixSlots[1], null, 'op193 deletes fixSlots[1]');
  // A fading op191 leaves a fade-out record instead of clearing at once.
  const fadeState = rop5CreateEffState();
  fadeState.slots[2] = {
    slot: 2, id: 9, setNo: 9, motNo: 0, loop: 1, x: 0, y: 0,
    fade: 0, fadeDir: null, alpha: 80, cutIdx: 0, tick: 0, done: false,
  };
  rop5DeleteEffSlots(fadeState, { op: 191, args: [9, 5] });
  assert.equal(fadeState.slots[2]?.fadeDir, 'out', 'fade 5 starts a fade-out');
  assert.equal(fadeState.slots[2]?.fadeState, 3, 'fadeState 3 = OUT');
  assert.equal(fadeState.slots[2]?.ticksLeft, 5);
  assert.equal(fadeState.slots[2]?.alpha, 80, 'fade-out starts from the live alpha');
});

// --- voice bleed-over: advance stops voice even when skip is off ----------
test('wave1-play: KeyProcPrint stops voice on advance even when skip === false', () => {
  const calls = [];
  let advanced = 0;
  const rt = {
    session: {
      state: () => ({ skip: false }),
      waits: () => ['text'],
      advanceText: () => { advanced += 1; },
    },
    audio: { playAudioEvent: (e) => calls.push(e) },
    print: { tw: { widths: [10], xs: [0], current: 0, revealed: 10, first: 0, max: 10 } },
    autoMode: false,
    ROP5_PLAY_AUTO_FRAMES: 30,
  };
  const r = rop5PlayKeyProcPrint(rt);
  assert.equal(r.verb, 'advanceText');
  assert.equal(advanced, 1);
  assert.deepEqual(calls, [{ k: 'advance' }], 'advance event is unconditional, not skip-gated');
});

// --- voice replay hitbox replays without advancing -------------------------
let playFixtureCache = null;
function playFixture() {
  if (playFixtureCache) return playFixtureCache;
  const script = new Uint8Array(fs.readFileSync(path.join(ROOT, 'public', 'assets5', 'blobs', 'script000.png', 'container.bin')));
  const { decoded, streams } = rop5DecodeScript(script, { decompress: (p) => decompressLzmaAlone(p) });
  const tables = parseRoP5Tables(new Uint8Array(fs.readFileSync(path.join(ROOT, 'public', 'assets5', 'blobs', 'xlsx.png', 'container.bin'))));
  playFixtureCache = { decoded, streams, tables };
  return playFixtureCache;
}

test('wave1-play: tapping the TalkS voice hitbox replays print.voice without advancing', () => {
  const { decoded, streams, tables } = playFixture();
  const events = [];
  const audio = {
    playAudioEvent(e) { events.push(e); },
    playUiSound() { /* ui sounds are not the voice lane */ },
    tickSound() { /* the loop owns the sound run */ },
    snapshot() { return { ch: [] }; },
  };
  let clock = 1000;
  const play = createRoP5PlayLoop({
    boot: { script: { streams, decoded }, suspendedOf: () => false, ctx2dOf: () => null },
    tables, audio, surface: SURFACE, measure: () => 8, storage: null, now: () => (clock += 16),
  });
  let seq = 0;
  const tap = (x, y) => {
    play.handleTouch({ kind: 'touch', phase: 'press', seq: ++seq, x, y });
    return play.handleTouch({ kind: 'touch', phase: 'release', seq: ++seq, x, y });
  };
  play.startBlock(126002);
  let voiceId = null;
  let voiceText = null;
  for (let i = 0; i < 1500 && voiceId === null; i += 1) {
    const before = events.length;
    const f = play.frame();
    assert.equal(f.refusal, null, `walk refused at frame ${i}: ${f.refusal}`);
    if ((f.waits ?? []).includes('text')) {
      const played = events.slice(before).find((e) => e.k === 'play' && e.bus === 2 && Number.isInteger(e.id) && e.id >= 0);
      if (played) {
        voiceId = played.id;
        voiceText = f.text;
        break;
      }
      tap(480, 320); // reveal-skip the typing
      play.frame();
      tap(480, 320); // advance the line
    }
    if (f.phase === 'done') break;
  }
  assert.ok(Number.isInteger(voiceId) && voiceId >= 0, 'walk reached a voiced TalkS line');

  const rect = rop5TalkVoiceRect(SURFACE);
  const before = events.length;
  tap(rect.x + 2, rect.y + 2);
  const replayed = events.slice(before);
  assert.ok(
    replayed.some((e) => e.k === 'play' && e.bus === 2 && e.ch === 0 && e.id === voiceId && e.loop === 1 && e.line === true),
    `voice replay event fired: ${JSON.stringify(replayed)}`,
  );
  assert.ok(!replayed.some((e) => e.k === 'advance'), 'replay never advances the dialogue');
  const after = play.frame();
  assert.equal(after.text, voiceText, 'the same line is still mounted after replay');
  assert.ok((after.waits ?? []).includes('text'), 'still parked on the same text wait');
});

// --- op127-129 bounded fadeFrames countdown + gs.objEventPending poll ------
// Helpers deliberately omit `rop5ObjSettledPatch` from `rt` unless a test
// installs it: the events lane must fall back cleanly for lightweight mocks.
function makeObjRt(uid, objPatch = {}) {
  const fieldView = {
    field: { width: 2000, height: 1200 },
    camera: { x: 0, y: 0, viewW: 960, viewH: 640, zoomPct: 100 },
    objects: [{
      index: 0, uid, type: 4, kind: 'sprite', setNo: 9, motion: 1, loop: 1,
      cutIdx: 0, tick: 0, pendingTicks: 0, motionDone: true, visible: true, fade: 100, fadeTarget: 100,
      fadeTo: 100, fadeStep: 0, fadeDone: true, fading: false, animating: false,
      eventActive: false, eventMode: null, eventFramesLeft: 0,
      x: 100, y: 100, w: 64, h: 64, action: 1, ...objPatch,
    }],
    byUid: new Map([[uid, 0]]),
  };
  return {
    fieldView, fieldMap: 0, autoObjState: {}, tables: null, objShowBit: () => 1, rop5ObjEventPatch,
  };
}

function objPoll(rt) {
  const st = {
    ev: { objBusy: true },
    gs: { objEventPending: () => rop5FieldObjEventPending(rt.fieldView) },
  };
  return { st, poll: () => pollObjEvent127(st) };
}

function stepRt(rt, lookup, times = 1) {
  for (let i = 0; i < times; i += 1) rt.fieldView = stepRoP5FieldView(rt.fieldView, lookup);
}

const multiCutLookup = () => ({
  spriteDatas: {
    1: { cuts: [{ duration: 0 }, { duration: 0 }, { duration: 0 }] },
    2: { cuts: [{ duration: 0 }, { duration: 0 }, { duration: 0 }] },
    3: { cuts: [{ duration: 0 }, { duration: 0 }, { duration: 0 }] },
  },
});

// op127(uid, fadeFrames, motion, loop) @0x111b92: e.g. args [7, 3, 3, 0] is
// fadeFrames=3, motion=3, loop=0 — never a fade level.
test('wave1-play: op127 mode 2 sets motion+loop with a bounded countdown (never fade)', () => {
  const ev = {
    op: 127, k: 'obj', name: 'SetChangeObjMot', args: [7, 3, 3, 0], uid: 7, mode: 2, fadeFrames: 3, motion: 3, loop: 0,
  };
  const patch = rop5ObjEventPatch(ev, true);
  assert.equal(patch.motion, 3);
  assert.equal(patch.loop, 0);
  assert.equal(patch.cutIdx, 0);
  assert.equal(patch.motionDone, true, 'the countdown lane, not cut completion, settles the poll');
  assert.equal(patch.animating, false);
  assert.equal(patch.eventActive, true);
  assert.equal(patch.eventMode, 2);
  assert.equal(patch.eventFramesLeft, 3);
  assert.ok(!('fade' in patch), 'op127 never writes fade = args[1..3]');
  assert.deepEqual(rop5ObjSettledPatch(ev, true), { motion: 3, loop: 0 });

  const rt = makeObjRt(7);
  rop5PlayApplyObjMediaEvent(rt, ev);
  const obj = rt.fieldView.objects[0];
  assert.equal(obj.motion, 3);
  assert.equal(obj.loop, 0);
  assert.equal(obj.motionDone, true);
  assert.equal(obj.fade, 100, 'motion change does not touch the fade level');
  assert.deepEqual(rt.autoObjState[0].items[7], { motion: 3, loop: 0 }, 'settled slice persisted, not the live patch');

  const { st, poll } = objPoll(rt);
  assert.deepEqual(rop5FieldObjEventPending(rt.fieldView), [{ type: 4, done: false }]);
  assert.equal(poll(), false, 'poll holds while the countdown runs');
  stepRt(rt, multiCutLookup, 2);
  assert.equal(poll(), false, 'countdown still running after 2 of 3 ticks');
  stepRt(rt, multiCutLookup, 1);
  assert.deepEqual(rop5FieldObjEventPending(rt.fieldView), [], 'countdown settled in exactly fadeFrames ticks');
  assert.equal(rt.fieldView.objects[0].eventActive, false);
  assert.equal(poll(), true, 'poll releases once the countdown finishes');
  assert.equal(st.ev.objBusy, false);
});

test('wave1-play: EP.1 block 2002 op127(2, 1, 1, 0) settles in 1 step (looping cuts / missing set)', () => {
  const ev = {
    op: 127, k: 'obj', name: 'SetChangeObjMot', args: [2, 1, 1, 0], uid: 2, mode: 2, fadeFrames: 1, motion: 1, loop: 0,
  };
  for (const lookup of [multiCutLookup, () => null, () => undefined]) {
    const rt = makeObjRt(2);
    rt.rop5ObjSettledPatch = rop5ObjSettledPatch;
    rop5PlayApplyObjMediaEvent(rt, ev);
    const { poll } = objPoll(rt);
    assert.equal(rt.fieldView.objects[0].loop, 0, 'args[3] is loop (args[1] is fadeFrames, not loop)');
    assert.equal(rt.fieldView.objects[0].motion, 1);
    assert.equal(poll(), false, 'one countdown frame pending');
    stepRt(rt, lookup, 1);
    assert.deepEqual(rop5FieldObjEventPending(rt.fieldView), [], 'settles in exactly 1 step regardless of cuts');
    assert.equal(poll(), true);
  }
});

test('wave1-play: op127 loop=1 fadeFrames=3 settles in exactly 3 ticks and loop stays 1', () => {
  const rt = makeObjRt(7);
  const { poll } = objPoll(rt);
  rop5PlayApplyObjMediaEvent(rt, {
    op: 127, k: 'obj', name: 'SetChangeObjMot', args: [7, 3, 3, 1], uid: 7, mode: 2, fadeFrames: 3, motion: 3, loop: 1,
  });
  assert.equal(rt.fieldView.objects[0].loop, 1);
  for (let i = 1; i <= 3; i += 1) {
    stepRt(rt, multiCutLookup, 1);
    if (i < 3) assert.equal(poll(), false, `tick ${i} of 3 still pending`);
  }
  assert.equal(poll(), true, 'looping motion never wedges the poll');
  assert.equal(rt.fieldView.objects[0].loop, 1, 'loop stays 1 after settling');
  assert.equal(rt.fieldView.objects[0].eventFramesLeft, 0);
});

test('wave1-play: op128(uid, 0) hides immediately; op128(uid, 5) fades out in 5 frames', () => {
  const rt0 = makeObjRt(2);
  rop5PlayApplyObjMediaEvent(rt0, {
    op: 128, k: 'obj', name: 'SetChangeObjMot', args: [2, 0], uid: 2, mode: 0, fadeFrames: 0, show: 0,
  });
  assert.equal(rt0.fieldView.objects[0].visible, false, 'fadeFrames 0 hides at once');
  assert.equal(rt0.fieldView.objects[0].fade, 0);
  assert.deepEqual(rop5FieldObjEventPending(rt0.fieldView), [], '0 pending ticks');
  assert.deepEqual(rt0.autoObjState[0].items[2], { visible: false, fade: 0 });

  const rt = makeObjRt(2);
  rop5PlayApplyObjMediaEvent(rt, {
    op: 128, k: 'obj', name: 'SetChangeObjMot', args: [2, 5], uid: 2, mode: 0, fadeFrames: 5, show: 0,
  });
  assert.deepEqual(rt.autoObjState[0].items[2], { visible: false, fade: 0 }, 'settled state is the hidden end-state');
  assert.equal(rt.fieldView.objects[0].visible, true, 'live object stays visible while fading out');
  assert.equal(rt.fieldView.objects[0].fade, 100);
  for (let i = 1; i <= 4; i += 1) {
    stepRt(rt, () => null, 1);
    assert.equal(rt.fieldView.objects[0].visible, true, `frame ${i} of 5 still visible`);
    assert.equal(rt.fieldView.objects[0].fade, 100 - i * 20);
    assert.deepEqual(rop5FieldObjEventPending(rt.fieldView), [{ type: 4, done: false }]);
  }
  stepRt(rt, () => null, 1);
  assert.equal(rt.fieldView.objects[0].visible, false, 'hidden at frame 5');
  assert.equal(rt.fieldView.objects[0].fade, 0);
  assert.deepEqual(rop5FieldObjEventPending(rt.fieldView), []);
});

test('wave1-play: op129(uid, 4, 2, 1) fades in over 4 frames with motion, settled {visible, fade:100, motion, loop}', () => {
  const ev = {
    op: 129, k: 'obj', name: 'SetChangeObjMot', args: [2, 4, 2, 1], uid: 2, mode: 1, fadeFrames: 4, motion: 2, loop: 1, show: true,
  };
  assert.deepEqual(rop5ObjSettledPatch(ev, false), { visible: true, fade: 100, motion: 2, loop: 1 });
  const rt = makeObjRt(2, { visible: false, fade: 0, fadeTo: 0, fadeTarget: 0 });
  const { poll } = objPoll(rt);
  rop5PlayApplyObjMediaEvent(rt, ev);
  assert.deepEqual(rt.autoObjState[0].items[2], { visible: true, fade: 100, motion: 2, loop: 1 });
  const live = rt.fieldView.objects[0];
  assert.equal(live.visible, true);
  assert.equal(live.fade, 0, 'fade-in starts at 0 live, but autoObjState already stores the settled 100');
  assert.equal(live.motion, 2);
  assert.equal(live.loop, 1);
  const fades = [];
  for (let i = 1; i <= 4; i += 1) {
    stepRt(rt, multiCutLookup, 1);
    fades.push(rt.fieldView.objects[0].fade);
    if (i < 4) assert.equal(poll(), false, `fade-in frame ${i} still pending`);
  }
  assert.deepEqual(fades, [25, 50, 75, 100], 'fade 0 -> 100 in exactly 4 ticks');
  assert.equal(poll(), true);
  assert.equal(rt.fieldView.objects[0].visible, true);
});

// --- canonical Form 3: UseButton equips via rt.item -------------------------
test('wave1-play: opening Form 3 and tapping UseButton equips the item (isItemCursorState 1)', () => {
  const item = createRoP5Item({ imgSetOf: (id) => (id === 3 ? 12 : 14) });
  item.initValue();
  item.initInventorySlot();
  assert.equal(item.insertItem(3), true);
  assert.equal(item.insertItem(5), true);
  // Pin the slot->icon-set lane directly (insertItem's img lane is table-fed in play).
  item.loadItem([[3, 12], [5, 14], ...Array.from({ length: 13 }, () => [-1, -1])]);
  assert.equal(item.isItemCursorState(), 0, 'nothing equipped before Form 3');

  const requested = [];
  const requestedImages = [];
  const rt = {
    item,
    tables: null,
    surface: SURFACE,
    mount: {
      requestSet: (id) => requested.push(id),
      requestImage: (setNo, imgNo) => requestedImages.push([setNo, imgNo]),
    },
    hudState: { passArt: 'rest' },
    eventLog: [],
    frozenPlay: (v) => Object.freeze(v),
    invenDrawer: null,
    invenCapture: null,
    invenForm: null,
    fetchBytes: null,
  };
  rt.closeInvenDrawer = rop5PlayCloseInvenDrawer.bind(null, rt);

  const opened = rop5PlayOpenInvenDrawer(rt, 'itembut');
  assert.equal(opened.status, 'drawer-open');
  assert.ok(rt.invenDrawer?.open, 'canonical Form 3 model opened');
  assert.equal(rt.invenDrawer.formId, 3);
  assert.deepEqual(requested, [230], `only SET_230 sprite set prefetched (${requested.join(',')})`);
  assert.deepEqual(requestedImages, [[12, 0], [14, 0]], 'item icon raw images prefetched via requestImage');

  const use = rt.invenDrawer.rects.useButton;
  rop5PlayInvenTouch(rt, { phase: 'press', x: use.x + 2, y: use.y + 2, seq: 1 });
  const verdict = rop5PlayInvenTouch(rt, { phase: 'release', x: use.x + 2, y: use.y + 2, seq: 2 });
  assert.equal(verdict.verb, 'inven-use');
  assert.equal(rt.invenDrawer, null, 'Form 3 closes on use');
  assert.equal(item.isItemCursorState(), 1, 'op224 now reads the equipped cursor state');
  assert.equal(item.snapshot().useMode, 1);
  assert.ok(rt.eventLog.some((m) => m.startsWith('inven:use:')), `use logged: ${rt.eventLog.join(',')}`);
});

// --- op254 scroll lock + op257 observable gates -----------------------------
test('wave1-play: op254 gates drag pan and op257 gates observeVisible', () => {
  const item = createRoP5Item({ imgSetOf: () => -1 });
  item.initValue();
  item.initInventorySlot();
  const rt = {
    eventLog: [],
    scrollLocked: false,
    fieldObservable: true,
    fieldMap: 0,
    fieldView: {
      camera: { x: 100, y: 100, viewW: 960, viewH: 640 },
      field: { width: 2000, height: 1200 },
      objects: [],
    },
    fieldTouchLive: () => true,
    rop5FieldDragStep,
    frozenPlay: (v) => Object.freeze(v),
    gameSwitch: { getSwitchMapBackScpIdx: () => -1 },
    dPass: { gs28: -1 },
    guestFlag: () => 0,
    hudTutoAvailable: () => 1,
    item,
    hudState: { observeActive: false },
  };

  rop5PlayApplyEvent(rt, { op: 254, k: 'tutorial', name: 'SetScrollLock', locked: true });
  assert.equal(rt.scrollLocked, true);
  rop5PlayFieldDragBegin(rt, 500, 300);
  assert.equal(rt.fieldDrag, null, 'scroll-locked press never starts a drag');
  assert.equal(rop5PlayFieldDragMoved(rt, { x: 700, y: 300, seq: 1 }), null, 'scroll-locked move never pans');

  rt.scrollLocked = false;
  rop5PlayFieldDragBegin(rt, 500, 300);
  assert.ok(rt.fieldDrag, 'unlocked press starts a drag (control)');
  const camBefore = rt.fieldView.camera.x;
  rop5PlayFieldDragMoved(rt, { x: 620, y: 300, seq: 2 });
  assert.ok(rt.fieldView.camera.x < camBefore, 'unlocked drag pans the camera (control)');

  assert.equal(rop5PlayHudLiveProps(rt).observeVisible, true, 'observable field shows Observe (control)');
  rop5PlayApplyEvent(rt, { op: 257, k: 'scene', name: 'SetCurrentFieldObservable', observable: false });
  assert.equal(rt.fieldObservable, false);
  assert.equal(rop5PlayHudLiveProps(rt).observeVisible, false, 'op257 false hides Observe');
  rop5PlayApplyEvent(rt, { op: 257, k: 'scene', name: 'SetCurrentFieldObservable', observable: true });
  assert.equal(rop5PlayHudLiveProps(rt).observeVisible, true, 'op257 true restores Observe');
});

// --- finite audio loops ------------------------------------------------------
test('wave1-play: finite loop=3 replays twice via ended, then stops on the third end', () => {
  let s = createRoP5Audio({ soundCount: 4177 });
  s.firstPlayDone = true;
  let r = audioHandle(s, { k: 'play', bus: 0, ch: 0, id: 1, vol: 100, loop: 3 });
  assert.equal(r.state.ch[0].loop, 3);
  assert.equal(r.state.ch[0].playing, true);

  r = audioHandle(r.state, { k: 'ended', bus: 0, ch: 0 });
  assert.equal(r.state.ch[0].loop, 2);
  assert.equal(r.state.ch[0].playing, true, 'first end replays');
  assert.ok(r.actions.some((a) => a.t === 'play' && a.loop === 2 && a.id === 1));

  r = audioHandle(r.state, { k: 'ended', bus: 0, ch: 0 });
  assert.equal(r.state.ch[0].loop, 1);
  assert.equal(r.state.ch[0].playing, true, 'second end replays');
  assert.ok(r.actions.some((a) => a.t === 'play' && a.loop === 1));

  r = audioHandle(r.state, { k: 'ended', bus: 0, ch: 0 });
  assert.equal(r.state.ch[0].playing, false, 'third end stops (loop===1 behaviour preserved)');

  // FX bus shares the finite-loop rule; loop 1 / infinite stay untouched.
  let fx = createRoP5Audio({ soundCount: 4177 });
  fx.firstPlayDone = true;
  let fr = audioHandle(fx, { k: 'play', bus: 1, ch: 0, id: 9, vol: 100, loop: 1 });
  fr = audioHandle(fr.state, { k: 'ended', bus: 1, ch: 0 });
  assert.equal(fr.state.ch[1].playing, false, 'loop===1 FX still stops on end');
});

// --- op136 ghost slot: the leave bounce must clear the VM slot --------------
// Native SetTalkCharLeave @0x13f868 writes enter=2; when the 6-frame leave
// bounce finishes (DrawTalkChar @0x13fa80 tick > 5) SetTalkCharNextState
// @0x13f9b0 -> InitTalkCharData @0x13f684 clears char/enter. The host bounce
// step must drive that clear via session.clearCharSlot, or the slot restarts
// every frame (ghost) and op135's occupied guard rejects later spawns.
// Minimal synthetic chunk (same stream shape as rop5-native-p5 buildChunk,
// texts omitted): op1 markers + the op135/136/2 commands below.
function ghostChunk(blocks) {
  const out = [];
  let prevFwd = 0;
  const push = (op, args, argc) => {
    out.push(op & 0xff, (op >> 8) & 0xff, args.length, prevFwd, 0, 0, 0, argc, ...args);
    prevFwd = args.length;
  };
  for (const block of blocks) {
    const id = block.id;
    push(1, [id & 0xff, (id >> 8) & 0xff, (id >> 16) & 0xff, (id >> 24) & 0xff], 1);
    for (const cmd of block.cmds) push(cmd[0], cmd.slice(1), cmd.length - 1);
  }
  return { bytes: new Uint8Array([...out, 0]), bank: out.length, count: blocks.length };
}

let ghostChunk1Cache = null;
function ghostRealChunk1() {
  if (ghostChunk1Cache) return ghostChunk1Cache;
  const meta = JSON.parse(fs.readFileSync(
    path.join(ROOT, 'tests', 'fixtures', 'rop5-script', 'streams.json'), 'utf8',
  ));
  const bin = fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop5-script', 'streams.bin'));
  const e = meta[1];
  ghostChunk1Cache = { bytes: bin.subarray(e.streamOff, e.streamOff + e.streamLen), bank: e.bank, count: e.hdrB };
  return ghostChunk1Cache;
}

test('wave1-play: op136 leave bounce clears the VM slot on frame 6 (no ghost, slot reusable)', () => {
  const session = createRoP5Session({
    chunks: new Map([[1, ghostRealChunk1()], [3, ghostChunk([
      // op135(char 11, slot 2, shift 0, motion 0, bef 0), op136(char 11), op2.
      { id: 1690, cmds: [[135, 11, 2, 0, 0, 0], [136, 11], [2]] },
      // op135(char 0, slot 2, shift 0, motion 0, bef 0), op2.
      { id: 1691, cmds: [[135, 0, 2, 0, 0, 0], [2]] },
    ])]]),
    gameState: { getTalkCharBefMotData: () => 0 },
  });
  session.fireBlock(1690);
  assert.equal(session.tick(1000).state, 'done');
  assert.equal(session.vmCharSlots()[2].char, 11);
  assert.equal(session.vmCharSlots()[2].enter, 2, 'op136 SetTalkCharLeave writes enter=2');

  let anims = session.vmCharSlots().map(() => null);
  const onCleared = (slot) => session.clearCharSlot(slot);
  for (let tick = 1; tick <= 5; tick += 1) {
    anims = rop5StepTalkChars(anims, session.vmCharSlots(), onCleared);
    assert.ok(anims[2], `leave bounce tick ${tick} of 6 still active`);
    assert.equal(session.vmCharSlots()[2].char, 11, `slot still mounted at tick ${tick}`);
    assert.equal(session.vmCharSlots()[2].enter, 2);
  }
  // Tick 6: the bounce reports cleared, which must clear the VM slot itself.
  anims = rop5StepTalkChars(anims, session.vmCharSlots(), onCleared);
  assert.equal(anims[2], null, 'bounce cleared on tick 6');
  assert.equal(session.vmCharSlots()[2].char, -1, 'clearCharSlot reset the slot (InitTalkCharData)');
  assert.equal(session.vmCharSlots()[2].enter, 0);

  // clearCharSlot guards out-of-range / non-integer slots without throwing.
  session.clearCharSlot(99);
  session.clearCharSlot(-1);
  session.clearCharSlot(1.5);

  // Next tick stays empty: no ghost bounce restart from a stale enter=2.
  anims = rop5StepTalkChars(anims, session.vmCharSlots(), onCleared);
  assert.equal(anims[2], null, 'no ghost restart after the clear');
  assert.equal(session.vmCharSlots()[2].char, -1);

  // The freed slot accepts a fresh op135 instead of hitting the occupied guard.
  session.fireBlock(1691);
  assert.equal(session.tick(1016).state, 'done');
  assert.equal(session.vmCharSlots()[2].char, 0, 'op135 mounts cleanly into the freed slot 2');
});
