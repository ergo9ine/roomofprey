// Wave 1 regression suite: every Stage-1 fix pinned against real staged
// blobs/tables and the real host factories.
//   P0-08 costume net legs + A-lane Map tail, P0-09 motion parks / mono /
//   skipui staff speed, P1-09 zoom-IN field camera+paint, P1-10 two-tap
//   advance, P1-11 backlog drag/chrome/leadId, P1-12 identity-transform
//   labels, P1-13 kind-3 form art / banner / shadow / prefetch, P1-14 op71
//   u32@20 two-line mono, P1-15 field-shake, P2 #11/#12/#13/#15/#16.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { parseRoP6Tables, getRoP6Cell, getRoP6Text } from '../../../src/packs/rop6/core/tables.js';
import { createRoP6GameSwitch, readRoP6Save, ROP6_SAVE_NS, serializeRoP6Save } from '../../../src/packs/rop6/core/save.js';
import { ROP6_COSTUME_NET_TASK } from '../../../src/packs/rop6/core/vm.js';
import { ROP6_OPCODES } from '../../../src/packs/rop6/core/opcodes.js';
import { createRoP6Boot, createRoP6PlayLoop, rop6ApplyFieldOrCamEvent, rop6PumpNetIntake, rop6StepSceneFx } from '../../../src/packs/rop6/host/boot.js';
import { ROP6_HELD_MOTION_PARKS, rop6MotionParkReady } from '../../../src/packs/rop6/host/boot-tick.js';
import { createRop6HostState } from '../../../src/packs/rop6/host/state.js';
import { createRop6OverlaysHost } from '../../../src/packs/rop6/host/overlays.js';
import { mountRoP6TalkextrasForm, roP6TalkextrasCell } from '../../../src/packs/rop6/ui/talk-extras.js';
import { parseRoP6Form } from '../../../src/packs/rop6/ui/forms.js';
import { createRoP6FieldView, createRoP6SlmResolver, parseRoP6Field, roP6FieldCameraFocus, roP6FieldSceneOps, roP6FieldSetZoom, roP6FieldSetZoomFactor, roP6FieldSetTouchEffect, roP6FieldStepTouchEffect, roP6FieldTouchScreenPos } from '../../../src/packs/rop6/render/field.js';
import { paintRoP6CutOp, paintRoP6FieldOps } from '../../../src/packs/rop6/render/paint.js';
import { planRoP6Scene } from '../../../src/packs/rop6/render/scene.js';
import { roP6FadeStageOps } from '../../../src/packs/rop6/render/effects.js';
import { rop6HandleBacklogPointerUp, rop6TapAdvanceText } from '../../../src/packs/rop6/render/play-overlay.js';
import { paintRoP6Backlog, paintRoP6BacklogScrollbar } from '../../../src/packs/rop6/render/backlog-paint.js';
import { bannerOps, ROP6_TALK_SKIP_STYLE, rop6TalkSkipLabelOps } from '../../../src/packs/rop6/render/talk-extras-painter.js';
import { rop6CachedFormArt, rop6PaintTalkControls, rop6PaintTalkExtraOverlay } from '../../../src/packs/rop6/render/ui-art-host.js';
import { paintRoP6DeviceText } from '../../../src/packs/rop6/render/text.js';
import { rop6BacklogNameColor } from '../../../src/packs/rop6/ui/backlog.js';
import { createRoP6AudioHost, ROP6_AUDIO_CHANNEL_IDS, ROP6_SILENT_WAV } from '../../../src/packs/rop6/ui/audio-host.js';
import { createRoP6DecodeClient } from '../../../src/packs/rop6/resources/decode-client.js';
import { createRoP6RangeFetch } from '../../../src/packs/rop6/resources/asset-transport.js';
import { createRoP6MonoFade } from '../../../src/packs/rop6/core/mono-fade.js';
import { createRoP6TypingFont } from '../../../src/packs/rop6/core/text-print.js';

const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
const ASSETS6 = path.join(ROOT, 'public', 'assets6');
const GAMEUI = path.join(ASSETS6, 'blobs', 'gameui.png');
const TABLES = parseRoP6Tables(new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'blobs', 'xlsx.png', 'container.bin'))));
const INFO = new Uint8Array(fs.readFileSync(path.join(GAMEUI, '0.bin')));
const blob = (n) => new Uint8Array(fs.readFileSync(path.join(GAMEUI, `1_${n}.bin`)));
const readSrc = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const SURFACE = { width: 1280, height: 768 };
const flush = async () => { for (let i = 0; i < 4; i += 1) await Promise.resolve(); await new Promise((r) => setTimeout(r, 0)); };

function memStorage() {
  const store = new Map();
  return { setItem: (k, v) => store.set(k, String(v)), getItem: (k) => (store.has(k) ? store.get(k) : null), removeItem: (k) => store.delete(k) };
}
const fetchJson = async (rel) => JSON.parse(fs.readFileSync(path.join(ASSETS6, rel), 'utf8'));
const fetchBytes = async (rel) => new Uint8Array(fs.readFileSync(path.join(ASSETS6, rel)));
const SLM = createRoP6SlmResolver(new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'blobs', 'slm.png', '0.bin'))));
function fieldBytes(m) {
  const f = SLM.fileOf(m);
  if (f.refusal) throw new Error(`map ${m}: ${f.refusal}`);
  return new Uint8Array(fs.readFileSync(path.join(ASSETS6, ...f.path.split('/'))));
}
async function makeLoop(storage, opts = {}) {
  const b = await createRoP6Boot({ fetchJson, fetchBytes, surface: SURFACE });
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: SURFACE, storage, ...opts });
  const lf = loop.loadFieldBytes(fieldBytes(1), 1);
  assert.ok(!lf.refusal && lf.fieldNo === 1, `field 1 shows up front (${JSON.stringify(lf)})`);
  return loop;
}
function field1View() {
  const parsed = parseRoP6Field(new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'blobs', 'slm.png', '1_1.bin'))), 1);
  return createRoP6FieldView(parsed, { fieldNo: 1, viewW: 1280, viewH: 768 });
}
function makeOverlaysRig(playOverrides = {}, hostOverrides = {}) {
  const hostState = createRop6HostState();
  const canvas = { dataset: {}, width: 1280, height: 768 };
  const play = { events: () => [], waits: () => [], ...playOverrides };
  const h = {
    hostState, canvas, surface: { width: 1280, height: 768 }, boot: { tables: TABLES },
    assetsHost: { infoBytes: INFO }, design: { w: 1280, h: 768 }, rop6DpCss: { w: 1280, h: 768 },
    rop6FetchForm: (n) => ({ st: 'ready', bytes: blob(n), form: parseRoP6Form(blob(n), { formIndex: n }) }),
    rop6DsSet: (k, v) => { canvas.dataset[k] = String(v); },
    toolsHost: () => ({}), vpfOpenedAt: {}, mode: 'play', tkRun: 0, play,
    ...hostOverrides,
  };
  return { oh: createRop6OverlaysHost(h), hostState, canvas, play };
}
function fakeFieldView() {
  return {
    header: { x: 0, y: 0, w: 1536, h: 768 }, real: { x: 0, y: 0, w: 1536, h: 768 },
    cam: { x: 0, y: 0 }, viewW: 1280, viewH: 768, zoom: 100,
    objects: [{ uid: 1, x: 100, y: 100, w: 40, h: 40, zoom: 100, real: { x: 100, y: 100, w: 40, h: 40 } }],
    pan: { pts: [], count: 0, step: 0 }, shake: { on: false, x: 0, y: 0 }, touchEffect: null,
  };
}
function makeSceneFx() {
  return {
    fades: [null, null], cutIns: [null, null], cutInSharedAlpha: 0, staffroll: null, staffSpeed: 5,
    flashlight: { active: true, state: 0, size: 100, cx: 10, cy: 20 }, flashlightAnim: null, flashlightEnable: null,
    fieldZoom: { fieldView: null, pct: 100 }, fieldZoomAnim: null, fieldShake: { on: false, x: 0, y: 0 },
    cameraFocus: { active: false, state: 0, big: false, cx: 0, cy: 0, alpha: 100, color: 0 },
    portraitAnim: new Map(), typingFont: { draw() {} }, manualTypingPause: false, mono: null,
    fieldMove: null, lastPanStep: { x: 0, y: 0 }, holdMotionParks: true,
  };
}
const stepCtx = (fieldView) => ({
  fieldView, tables: TABLES, costumeCatalog: null, sprites: null, pausedFrame: false,
  speaking: false, typingActive: false, backlogOpen: false, waits: [], holdMotionParks: true,
});

// ---------------------------------------------------------------------------
// P0-08: costume-wear (op246/247/248 -> T16) / costume-buy (op249/250 ->
// T17) net intake, and the A-lane Map tail surviving net-leg/opt writes.
// ---------------------------------------------------------------------------

test('P0-08: rop6PumpNetIntake routes costume-wear to T16 and costume-buy to T17', () => {
  assert.deepEqual({ ...ROP6_COSTUME_NET_TASK }, { 246: 16, 247: 16, 248: 16, 249: 17, 250: 17 });
  for (const op of [246, 247, 248]) {
    const due = [];
    rop6PumpNetIntake({ k: 'costume-wear', netTask: 16, op, s: 3, h: 1, b: 2 }, {}, {}, due);
    assert.deepEqual(due, [{ op, task: 16, args: { op, s: 3, h: 1, b: 2 } }], `op${op} -> T16 costume/wear`);
  }
  for (const op of [249, 250]) {
    const due = [];
    rop6PumpNetIntake({ k: 'costume-buy', netTask: 17, op, char: 7, h: 1, b: 2 }, {}, {}, due);
    assert.deepEqual(due, [{ op, task: 17, args: { op, char: 7, h: 1, b: 2 } }], `op${op} -> T17`);
  }
});

test('P0-08: rop6PersistMapLeg keeps the stored D Map tail on net-leg/opt/op116 writes (never the live Map+8)', async () => {
  const storage = memStorage();
  storage.setItem(`${ROP6_SAVE_NS}save`, JSON.stringify(serializeRoP6Save(createRoP6GameSwitch(), new Uint8Array(0), 1, { map: { id: 267, sub: -1 } })));
  const loop = await makeLoop(storage);
  loop.continueSaved({ id: 243, sub: -1 }, { restoreOnly: true });
  assert.deepEqual(loop.mapTail(), { id: 243, sub: -1 }, 'live Map+8 armed at 243');
  const netLeg = loop.autosave({ auto: false, via: 'net-leg' });
  assert.deepEqual(netLeg.map, { id: 267, sub: -1 }, "via 'net-leg' (T16 costume/wear Save(8)) carries the STORED tail");
  assert.deepEqual(readRoP6Save(storage).map, { id: 267, sub: -1 }, 'envelope on disk still carries [267,-1]');
  const opt = loop.autosave({ auto: true, via: 'opt' });
  assert.deepEqual(opt.map, { id: 267, sub: -1 }, "via 'opt' also carries the STORED tail");
  assert.deepEqual(loop.mapTail(), { id: 243, sub: -1 }, 'live Map+8 untouched by A-lane writes');
});

// ---------------------------------------------------------------------------
// P0-09: motion parks (default instant, held kinds, skip override), the
// mono window skip/two-tap lane, and the skipui staff-speed hold.
// ---------------------------------------------------------------------------

test('P0-09: holdMotionParks defaults to instant release; held kinds wait for their motion; skip releases at once', () => {
  assert.deepEqual([...ROP6_HELD_MOTION_PARKS], ['mono', 'staff', 'fadestate', 'field', 'fieldzoom', 'flashlightcam', 'flashlight', 'cutin']);
  const busyFx = {
    mono: { done: false }, staffroll: { active: true }, fades: [{ done: false }],
    cutIns: [{ action: 0, alpha: 10 }], fieldZoomAnim: { done: false },
    flashlightAnim: { done: false }, flashlightEnable: { done: false },
  };
  const busyRt = { holdMotionParks: true, sceneFx: busyFx, fieldView: { pan: { pts: [[1, 1]] } } };
  for (const w of ROP6_HELD_MOTION_PARKS) assert.equal(rop6MotionParkReady(busyRt, w), false, `${w} held while its motion runs`);
  const doneFx = {
    mono: { done: true }, staffroll: { active: false }, fades: [{ done: true }],
    cutIns: [{ action: 0, alpha: 100 }, { action: 2, alpha: 0 }], fieldZoomAnim: { done: true },
    flashlightAnim: { done: true }, flashlightEnable: { done: true },
  };
  const doneRt = { holdMotionParks: true, sceneFx: doneFx, fieldView: { pan: { pts: [] } } };
  for (const w of ROP6_HELD_MOTION_PARKS) assert.equal(rop6MotionParkReady(doneRt, w), true, `${w} releases when its motion completes`);
  const instantRt = { holdMotionParks: false, sceneFx: busyFx, fieldView: { pan: { pts: [[1, 1]] } } };
  for (const w of ROP6_HELD_MOTION_PARKS) assert.equal(rop6MotionParkReady(instantRt, w), true, `${w} default (holdMotionParks:false) releases instantly`);
  for (const w of ROP6_HELD_MOTION_PARKS) assert.equal(rop6MotionParkReady(busyRt, w, true), true, `${w} skip releases instantly even when held`);
  assert.equal(rop6MotionParkReady(busyRt, 'text'), true, 'unheld waits never park');
});

function monoRig() {
  const calls = [];
  let cleared = 0;
  const mount = {
    formId: 16,
    byName: new Map([['_sgSkipBut', { offset: 1, rect: { x: 10, y: 10, w: 60, h: 24 }, kindName: 'SpriteGroup', id16: 1 }]]),
    adj: new Map(),
  };
  const rig = makeOverlaysRig({
    typingState: () => ({ font: { total: 5, curLine: 0 } }),
    keyProcPrint: () => calls.push('key'),
    stepTypingFrame: (o) => calls.push(['step', o]),
    resolveMono: () => calls.push('resolve'),
  });
  const mono = { win: 0, skipClear: () => { cleared += 1; }, tap: () => ({ done: false }) };
  rig.hostState.overlays.mono = { mount, mono, revealed: false };
  return { ...rig, calls, cleared: () => cleared };
}

test('P0-09: ov.mono _sgSkipBut tap dismisses at once (skipClear + resolveMono)', () => {
  const rig = monoRig();
  const out = rig.oh.narrTap(20, 15, 'release');
  assert.deepEqual(out, { k: 'mono-skip', done: true, skipped: true });
  assert.equal(rig.cleared(), 1);
  assert.equal(rig.hostState.overlays.mono, null);
  assert.ok(rig.calls.includes('resolve'), 'resolveMono released the park');
});

test('P0-09: ov.mono win-0 two-tap reveal -> dismiss', () => {
  const rig = monoRig();
  const first = rig.oh.narrTap(500, 500, 'release');
  assert.equal(first.reveal, true, 'first tap only reveals');
  assert.equal(first.done, false);
  assert.ok(rig.hostState.overlays.mono, 'window stays after reveal');
  assert.ok(rig.calls.includes('key'), 'keyProcPrint ran the reveal');
  assert.deepEqual(rig.calls.find((c) => Array.isArray(c)), ['step', { pause: false }]);
  const second = rig.oh.narrTap(500, 500, 'release');
  assert.equal(second.done, true, 'second tap dismisses');
  assert.equal(rig.hostState.overlays.mono, null);
  assert.equal(rig.cleared(), 1);
});

test('valid typed win0 release tap uses tapMonoTyping and never resolves during hold or outro', () => {
  const peerFade = createRoP6MonoFade(0, [40, 10]);
  if (!peerFade) {
    const legacy = monoRig();
    assert.equal(legacy.oh.narrTap(500, 500, 'release').reveal, true, 'without the peer fade the legacy reveal lane still answers');
    return;
  }
  const calls = [];
  let phase = 0;
  let cleared = 0;
  const mount = {
    formId: 16,
    byName: new Map([['_sgSkipBut', { offset: 1, rect: { x: 10, y: 10, w: 60, h: 24 }, kindName: 'SpriteGroup', id16: 1 }]]),
    adj: new Map(),
  };
  const rig = makeOverlaysRig({
    typingState: () => ({ typing: true, font: { total: 1, curLine: 0 } }),
    tapMonoTyping: () => { calls.push('typed'); return { done: false, reveal: phase === 0 }; },
    keyProcPrint: () => calls.push('key'),
    stepTypingFrame: () => calls.push('step'),
    resolveMono: () => calls.push('resolve'),
  });
  const mono = { win: 0, skipClear: () => { cleared += 1; }, tap: () => { calls.push('moTap'); return { done: false }; } };
  rig.hostState.overlays.mono = { mount, mono, revealed: false };
  assert.deepEqual(rig.oh.narrTap(500, 500, 'release'), { k: 'mono-tap', done: false, reveal: true });
  assert.deepEqual(calls, ['typed'], 'the typed tap ran once with no legacy reveal advance');
  assert.equal(rig.hostState.overlays.mono.revealed, false, 'the legacy latch stayed untouched');
  phase = 2;
  assert.deepEqual(rig.oh.narrTap(500, 500, 'release'), { k: 'mono-tap', done: false, reveal: false });
  phase = 1;
  assert.deepEqual(rig.oh.narrTap(500, 500, 'release'), { k: 'mono-tap', done: false, reveal: false });
  assert.deepEqual(calls, ['typed', 'typed', 'typed'], 'hold and outro taps were consumed without resolving');
  assert.ok(rig.hostState.overlays.mono, 'the window stayed through hold and outro taps');
  assert.equal(cleared, 0);
  assert.deepEqual(rig.oh.narrTap(20, 15, 'release'), { k: 'mono-skip', done: true, skipped: true });
  assert.equal(cleared, 1, 'the skip button still dismisses at once');
  assert.equal(rig.hostState.overlays.mono, null);
  assert.ok(calls.includes('resolve'), 'the skip button released the park');
});

test('win0 release tap with a null typed verdict keeps the legacy two tap latch', () => {
  const calls = [];
  let cleared = 0;
  const mount = {
    formId: 16,
    byName: new Map([['_sgSkipBut', { offset: 1, rect: { x: 10, y: 10, w: 60, h: 24 }, kindName: 'SpriteGroup', id16: 1 }]]),
    adj: new Map(),
  };
  const rig = makeOverlaysRig({
    typingState: () => ({ font: { total: 5, curLine: 0 } }),
    tapMonoTyping: () => null,
    keyProcPrint: () => calls.push('key'),
    stepTypingFrame: (o) => calls.push(['step', o]),
    resolveMono: () => calls.push('resolve'),
  });
  const mono = { win: 0, skipClear: () => { cleared += 1; }, tap: () => ({ done: false }) };
  rig.hostState.overlays.mono = { mount, mono, revealed: false };
  const first = rig.oh.narrTap(500, 500, 'release');
  assert.equal(first.reveal, true, 'a null typed verdict falls through to the legacy reveal');
  assert.equal(first.done, false);
  assert.ok(rig.hostState.overlays.mono, 'the mock window stays after the reveal tap');
  const second = rig.oh.narrTap(500, 500, 'release');
  assert.equal(second.done, true, 'the mock window dismisses on the second tap');
  assert.equal(rig.hostState.overlays.mono, null);
  assert.equal(cleared, 1);
});

test('timed win0 paint passes the real typing snapshot to the text draw', () => {
  const snapshot = { typing: true, font: { total: 1, curLine: 0, revealed: 10, pageBase: 0, linesPerPage: 8, budget: 10, complete: false } };
  const draws = [];
  const rig = makeOverlaysRig({
    monoFadeState: () => ({ fade: { tracks: [{ phase: 0, alpha: 100 }], done: false }, lines: ['안녕'] }),
    typingState: () => snapshot,
  }, {
    rop6UiArtHost: () => null,
    rop6Txt: { advance: () => () => 10, space: () => 10 },
    rop6TxtDraw: (key, draw) => { draws.push(draw); return { glyphs: 1, lines: 1, oob: 0, colors: [], box: { x: 0, y: 0, w: 10, h: 10 }, text: draw.text }; },
  });
  const mount = {
    formId: 16,
    byName: new Map([['_sgSkipBut', { offset: 1, rect: { x: 10, y: 10, w: 60, h: 24 }, kindName: 'SpriteGroup', id16: 1 }]]),
    adj: new Map(),
  };
  rig.hostState.overlays.mono = { mount, mono: { win: 0, text: '안녕', slots: [0, -1] } };
  rig.oh.txtOverlays();
  assert.equal(draws.length, 1, 'the timed line drew once');
  assert.equal(draws[0].typing, snapshot, 'the draw carried the typing snapshot for glyph slicing');
  assert.equal(draws[0].alpha, 100);
  assert.equal(draws[0].text, '안녕');
});

test('typed win0 scene step ignores stale typing end on its first tick and holds at age 17', () => {
  const fade = createRoP6MonoFade(0, [40, 10]);
  if (!fade) return;
  const font = createRoP6TypingFont();
  font.setTyping({ widths: [153], linesPerPage: 8, pixel: 10, width: 1280 });
  assert.equal(font.isTypingEnd(), true, 'a fresh font reads stale end before its first draw');
  let draws = 0;
  const realDraw = font.draw;
  font.draw = (opts) => { draws += 1; return realDraw(opts); };
  const fx = makeSceneFx();
  fx.typingFont = font;
  fx.mono = { win: 0, text: 'x', fade, params: [40, 10], typing: true, linesPerPage: 8, done: false, elapsed: 0, holdFrames: 600 };
  const ctx = { ...stepCtx(fakeFieldView()), typingActive: true, waits: ['mono'] };
  const snap = () => [fx.mono.fade.tracks[0].phase, fx.mono.fade.tracks[0].alpha];
  const stepTo = (age) => { while (fx.mono.elapsed < age) rop6StepSceneFx(fx, ctx); };
  stepTo(1);
  assert.deepEqual(snap(), [0, 100], 'the first tick stayed in phase 0 at full alpha');
  stepTo(16);
  assert.deepEqual(snap(), [0, 100], 'typing still owned the window at age 16');
  stepTo(17);
  assert.deepEqual(snap(), [2, 100], 'the hold began at age 17');
  stepTo(57);
  assert.deepEqual(snap(), [2, 100], 'the hold held at age 57');
  stepTo(58);
  assert.deepEqual(snap(), [1, 90], 'the outro began at age 58');
  stepTo(68);
  assert.deepEqual(snap(), [1, 0], 'the outro reached zero alpha at age 68');
  const drawsBeforeHidden = draws;
  stepTo(69);
  assert.deepEqual(snap(), [-1, 0], 'the window hid at age 69');
  assert.equal(fx.mono.done, true);
  assert.equal(draws, drawsBeforeHidden, 'the hidden tick drew no typing frame');
  rop6StepSceneFx(fx, ctx);
  assert.equal(draws, drawsBeforeHidden, 'no typing frame drew after the hidden tick');
});

test('play tapMonoTyping answers null without a typed win0 mono', async () => {
  const loop = await makeLoop(memStorage());
  assert.equal(typeof loop.tapMonoTyping, 'function');
  assert.equal(loop.tapMonoTyping(), null);
});

test('P0-09: ov.skipui hold writes setStaffWord(10); release/cancel restore setStaffWord(5)', () => {
  const words = [];
  const rig = makeOverlaysRig({ setStaffWord: (v) => words.push(v) });
  const mount = mountRoP6TalkextrasForm(blob(39), INFO, 40);
  rig.hostState.overlays.skipui = { mount };
  const rect = roP6TalkextrasCell(mount, '_pnlTTalk').rect;
  const cx = rect.x + Math.floor(rect.w / 2);
  const cy = rect.y + Math.floor(rect.h / 2);
  assert.equal(rig.oh.skipUiTap(cx, cy, 'press').k, 'skipui-staff');
  assert.deepEqual(words, [10], 'press holds 2x staff speed');
  assert.equal(rig.hostState.overlays.skipuiHeld, true);
  rig.oh.skipUiTap(cx, cy, 'release');
  assert.deepEqual(words, [10, 5], 'release restores 1x');
  assert.equal(rig.hostState.overlays.skipuiHeld, false);
  rig.oh.skipUiTap(cx, cy, 'press');
  assert.deepEqual(rig.oh.skipUiTap(0, 0, 'cancel'), { k: 'skipui-staff', value: 5 });
  assert.deepEqual(words, [10, 5, 10, 5], 'cancel also restores 1x');
});

test('P0-09: staffroll end clears a held skipui back to setStaffWord(5) (no 2x residue)', () => {
  const words = [];
  const rig = makeOverlaysRig({ setStaffWord: (v) => words.push(v) });
  rig.hostState.overlays.skipui = { mount: {} };
  rig.hostState.overlays.skipuiHeld = true;
  rig.oh.surfacesFrame();
  assert.equal(rig.hostState.overlays.skipui, null, 'skipui cleaned when no staff wait remains');
  assert.equal(rig.hostState.overlays.skipuiHeld, false);
  assert.deepEqual(words, [5], 'held speed restored on staffroll end');
});

// ---------------------------------------------------------------------------
// P1-09 (+ P2 #15): zoom-IN floors, camera clamp on the scaled real rect,
// zoom-scaled paint + scaled culling, multi-frame op85/op90 animation.
// ---------------------------------------------------------------------------

test('P1-09: field zoom setters floor zoom-IN (max(v,100) / max(f,1.0)) and rejects stay put', () => {
  const view = field1View();
  assert.equal(roP6FieldSetZoom(view, 0), false);
  assert.equal(roP6FieldSetZoom(view, -3), false);
  assert.equal(view.zoom, 100);
  assert.equal(roP6FieldSetZoom(view, 50), true);
  assert.equal(view.zoom, 100, 'SetZoom(50) floors to 100');
  assert.equal(roP6FieldSetZoom(view, 150), true);
  assert.equal(view.zoom, 150);
  assert.equal(roP6FieldSetZoomFactor(view, 0), false);
  assert.equal(roP6FieldSetZoomFactor(view, -1), false);
  assert.equal(view.zoom, 150, 'rejected factor writes leave Z unchanged');
  assert.equal(roP6FieldSetZoomFactor(view, 0.5), true);
  assert.equal(view.zoom, 100, 'SetZoomFactor(0.5) floors to 100');
  assert.equal(roP6FieldSetZoomFactor(view, 1.5), true);
  assert.equal(view.zoom, 150);
});

test('P1-09: roP6FieldCameraFocus clamps against the SCALED view.real w/h', () => {
  const view = {
    header: { w: 1536, h: 768 }, real: { w: 2304, h: 1152 },
    viewW: 1280, viewH: 768, cam: { x: 9, y: 9 },
  };
  assert.deepEqual(roP6FieldCameraFocus(view, 99999, 99999), { x: 1024, y: 384 }, '2304-1280 / 1152-768 (scaled window, not the 1536x768 header)');
  assert.deepEqual(roP6FieldCameraFocus(view, -99999, -99999), { x: 0, y: 0 });
  const bare = { header: { w: 1536, h: 768 }, viewW: 1280, viewH: 768, cam: { x: 9, y: 9 } };
  assert.deepEqual(roP6FieldCameraFocus(bare, 99999, 99999), { x: 256, y: 0 }, 'no flashed real rect falls back to the header box');
});

function recordingCtx() {
  return {
    canvas: { width: 1280, height: 768 }, globalAlpha: 1, globalCompositeOperation: 'source-over',
    globalAlphaValue: 1, scales: [], draws: [],
    save() {}, restore() {}, translate() {}, rotate() {},
    scale(x, y) { this.scales.push([x, y]); },
    drawImage(...a) { this.draws.push(a); },
  };
}
function syntheticParsed() {
  return {
    header: { imageSetNo: 7 },
    frames: [{ parts: [{ image: 0, dx: 80, dy: 0, flip: 0, link: 0 }], linkIdx: 0 }],
    spriteDatas: [{ data1: 0, cuts: [{ frame: 0, dx: 0, dy: 0, link: 0, duration: 1 }] }],
    links: [],
  };
}

test('P1-09: paintRoP6CutOp/paintRoP6FieldOps scale by zoom and cull on the SCALED box', () => {
  const parsed = syntheticParsed();
  const deps = { set: () => parsed, image: () => ({ w: 10, h: 10, rgba: new Uint8Array(400) }) };
  const plain = recordingCtx();
  const r100 = paintRoP6CutOp(plain, { set: 1, dataIdx: 0, cutIdx: 0, x: -100, y: 100, zoom: 100 }, deps);
  assert.equal(plain.draws.length, 0, 'unscaled box at x=-20 is offscreen: culled, nothing painted');
  assert.equal(r100.parts, 1);
  const zoomed = recordingCtx();
  const r150 = paintRoP6CutOp(zoomed, { set: 1, dataIdx: 0, cutIdx: 0, x: -100, y: 100, zoom: 150 }, deps);
  assert.equal(zoomed.draws.length, 1, 'scaled box reaches x=20: painted');
  assert.ok(zoomed.scales.length > 0 && zoomed.scales.every(([sx, sy]) => sx === 1.5 && sy === 1.5), 'fx scale = zoom/100 on every part');
  assert.equal(r150.drawn, 1);
  const viaField = recordingCtx();
  const res = paintRoP6FieldOps(viaField, [{ op: 'field-sprite', uid: 1, set: 1, motion: 0, cut: 0, x: -100, y: 100, zoom: 150 }], deps);
  assert.equal(res[0].drawn, 1);
  assert.equal(viaField.draws.length, 1, 'field ops carry the zoom through to the paint');
});

test('P1-09: holdMotionParks:true animates op85 zoom over frames (instant when false)', () => {
  const view = fakeFieldView();
  const fx = makeSceneFx();
  rop6ApplyFieldOrCamEvent(fx, { k: 'field', op: 85, args: [1, 150, 4] }, view);
  assert.deepEqual(
    { from: fx.fieldZoomAnim.fromPct, to: fx.fieldZoomAnim.toPct, steps: fx.fieldZoomAnim.steps },
    { from: 100, to: 150, steps: 4 },
  );
  assert.equal(fx.fieldZoom.pct, 100, 'start pct held until the anim steps');
  assert.equal(view.zoom, 100);
  rop6StepSceneFx(fx, stepCtx(view));
  assert.equal(fx.fieldZoom.pct, 113, 'linear interpolation step 1/4');
  rop6StepSceneFx(fx, stepCtx(view));
  rop6StepSceneFx(fx, stepCtx(view));
  rop6StepSceneFx(fx, stepCtx(view));
  assert.equal(fx.fieldZoom.pct, 150);
  assert.equal(fx.fieldZoomAnim.done, true);
  assert.equal(view.zoom, 150, 'the settled zoom lands on the field view');
  const view2 = fakeFieldView();
  const fx2 = { ...makeSceneFx(), holdMotionParks: false };
  rop6ApplyFieldOrCamEvent(fx2, { k: 'field', op: 85, args: [1, 150, 4] }, view2);
  assert.equal(fx2.fieldZoomAnim, null, 'no multi-frame anim without the hold');
  assert.equal(view2.zoom, 150, 'instant zoom lands immediately');
});

function fieldSeven() {
  const bytes = fs.readFileSync(path.join(ASSETS6, 'blobs', 'slm.png', '1_7.bin'));
  return createRoP6FieldView(parseRoP6Field(new Uint8Array(bytes), 7));
}

test('map 7 window zoom follows the target on every frame and clamps the final view (7065)', () => {
  const view = fieldSeven();
  const fx = makeSceneFx();
  assert.deepEqual([view.header.w, view.header.h], [1536, 768]);
  const zoom = (pct) => rop6ApplyFieldOrCamEvent(fx, { k: 'field', op: 85, args: [6, pct, 6] }, view);
  for (const target of [130, 100]) {
    zoom(target);
    for (let i = 0; i < 6; i += 1) {
      rop6StepSceneFx(fx, stepCtx(view));
      assert.equal(view.cam.x, Math.trunc(1536 * view.zoom / 100) - 1280, `right edge at ${view.zoom}%`);
      assert.equal(view.cam.y, 0);
    }
  }
  assert.deepEqual(view.cam, { x: 256, y: 0 });
});

test('instant field zoom uses the new scaled origin and integer half-size of an interior target', () => {
  const view = fieldSeven();
  const fx = makeSceneFx();
  // uid 9 has x=397 and w=624. At 115% its center is 456 + (717 >> 1).
  rop6ApplyFieldOrCamEvent(fx, { k: 'field', op: 85, args: [9, 115, 1] }, view);
  assert.deepEqual(view.cam, { x: 174, y: 0 });
  rop6ApplyFieldOrCamEvent(fx, { k: 'field', op: 85, args: [9, 100, 1] }, view);
  assert.deepEqual(view.cam, { x: 69, y: 0 });
});

test('uid -1 keeps the last field touch after the ring disappears', () => {
  const view = fieldSeven();
  const fx = makeSceneFx();
  roP6FieldSetTouchEffect(view, 900, 400, 0, [1]);
  roP6FieldStepTouchEffect(view);
  assert.equal(view.touchEffect, null);
  rop6ApplyFieldOrCamEvent(fx, { k: 'field', op: 85, args: [-1, 130, 1] }, view);
  assert.deepEqual(view.cam, { x: 530, y: 136 });
});

// ---------------------------------------------------------------------------
// Wave-1 field-move regression: op80/81/82/83 move the CAMERA (clamped,
// interpolated on fieldMove) — never the draw-only pan list — and the
// uid=-1 touch lane stores true field-space coords when cam is scrolled.
// ---------------------------------------------------------------------------

function fieldMoveView(cam, objReal) {
  return {
    header: { x: 0, y: 0, w: 1536, h: 768 }, real: { x: 0, y: 0, w: 1536, h: 768 },
    cam: { ...cam }, viewW: 1280, viewH: 768, zoom: 100,
    objects: [{
      uid: 2, kind: 'sprite', visible: true, setNo: 7, motion: 0, cut: 0, alpha: 100, at: 0,
      x: objReal.x, y: objReal.y, w: objReal.w, h: objReal.h, zoom: 100, real: { ...objReal },
    }],
    sprites: new Map([[7, { header: { imageSetNo: 42 } }]]),
    pan: { pts: [], count: 0, step: 0 }, shake: { on: false, x: 0, y: 0 },
    touchEffect: null, lastTouch: null,
  };
}
const spriteOpOf = (view) => roP6FieldSceneOps(view).find((o) => o.uid === 2);

test('field-move a: op80 on an already-clamped camera is a 0-step no-op (fieldMove null, no pan, no scene shift)', () => {
  // Object centre (1040, 100): clamped cam target is (256, 0) — already there.
  const view = fieldMoveView({ x: 256, y: 0 }, { x: 1000, y: 80, w: 80, h: 40 });
  const fx = makeSceneFx();
  const before = spriteOpOf(view);
  assert.deepEqual({ x: before.x, y: before.y }, { x: 744, y: 80 });
  rop6ApplyFieldOrCamEvent(fx, { k: 'field', op: 80, args: [2, 10] }, view);
  assert.equal(fx.fieldMove, null, 'clamped target == current cam: 0 frames, 0 jump');
  assert.equal(view.pan.pts.length, 0, 'no draw-offset pan list was built');
  for (let i = 0; i < 3; i += 1) {
    rop6StepSceneFx(fx, stepCtx(view));
    assert.deepEqual(view.cam, { x: 256, y: 0 });
    assert.deepEqual(fx.lastPanStep, { x: 0, y: 0 });
  }
  const after = spriteOpOf(view);
  assert.deepEqual({ x: after.x, y: after.y }, { x: before.x, y: before.y }, 'zero x/y shift in scene ops');
});

test('field-move b: op80 interpolates the clamped camera over 10 steps with no double-apply and no vertical shift', () => {
  // Object centre (1040, 339): clamped cam target is (256, 0) from (0, 0).
  const view = fieldMoveView({ x: 0, y: 0 }, { x: 1000, y: 319, w: 80, h: 40 });
  const fx = makeSceneFx();
  rop6ApplyFieldOrCamEvent(fx, { k: 'field', op: 80, args: [2, 10] }, view);
  assert.ok(fx.fieldMove, 'a multi-step move is armed');
  assert.deepEqual({ fromX: fx.fieldMove.fromX, fromY: fx.fieldMove.fromY, toX: fx.fieldMove.toX, toY: fx.fieldMove.toY, steps: fx.fieldMove.steps },
    { fromX: 0, fromY: 0, toX: 256, toY: 0, steps: 10 });
  const seen = [];
  for (let i = 1; i <= 10; i += 1) {
    rop6StepSceneFx(fx, stepCtx(view));
    seen.push(view.cam.x);
    assert.equal(view.cam.y, 0, `step ${i}: no vertical shift`);
    assert.deepEqual(fx.lastPanStep, { x: 0, y: 0 }, `step ${i}: pan is draw-only, never the camera lane`);
    const op = spriteOpOf(view);
    assert.equal(op.x, 1000 - view.cam.x, `step ${i}: sprite x = real.x - cam.x (no double-apply)`);
    assert.equal(op.y, 319, `step ${i}: sprite y = real.y`);
    assert.equal(fx.fieldMove.done, i === 10, `step ${i}: done only at step 10 (no end snap)`);
  }
  assert.deepEqual(seen, [26, 51, 77, 102, 128, 154, 179, 205, 230, 256], 'cam.x advances monotonically 0 -> 256');
});

test('field-move c: op80 with holdMotionParks:false lands immediately on the clamped target', () => {
  const view = fieldMoveView({ x: 0, y: 0 }, { x: 1000, y: 319, w: 80, h: 40 });
  const fx = { ...makeSceneFx(), holdMotionParks: false };
  rop6ApplyFieldOrCamEvent(fx, { k: 'field', op: 80, args: [2, 10] }, view);
  assert.equal(fx.fieldMove, null);
  assert.deepEqual(view.cam, { x: 256, y: 0 }, 'instant lane lands on the clamped target camera');
  rop6StepSceneFx(fx, stepCtx(view));
  assert.deepEqual(view.cam, { x: 256, y: 0 });
  assert.deepEqual(fx.lastPanStep, { x: 0, y: 0 });
});

test('field-move d: uid=-1 touch at a scrolled camera stores field-space coords (op80/op85 target the scrolled world point)', () => {
  const view = fieldMoveView({ x: 256, y: 0 }, { x: 1000, y: 319, w: 80, h: 40 });
  roP6FieldSetTouchEffect(view, 400, 300, 0, [1]);
  assert.equal(view.lastTouch.px, 400 + 256, 'px is true unscaled field space, cam included');
  assert.equal(view.lastTouch.py, 300);
  assert.deepEqual(roP6FieldTouchScreenPos(view), { x: 400, y: 300 }, 'screen pos round-trips at the arming camera');
  const fx = { ...makeSceneFx(), holdMotionParks: false };
  rop6ApplyFieldOrCamEvent(fx, { k: 'field', op: 80, args: [-1, 10] }, view);
  assert.equal(fx.fieldMove, null);
  assert.deepEqual(view.cam, { x: 16, y: 0 }, 'op80 uid=-1 centres on world (656,300), never jerks left to cam 0');

  const view2 = fieldMoveView({ x: 256, y: 0 }, { x: 1000, y: 319, w: 80, h: 40 });
  roP6FieldSetTouchEffect(view2, 400, 300, 0, [1]);
  assert.equal(view2.lastTouch.px, 656);
  const fx2 = makeSceneFx();
  rop6ApplyFieldOrCamEvent(fx2, { k: 'field', op: 85, args: [-1, 130, 1] }, view2);
  assert.equal(fx2.fieldMove, null);
  assert.deepEqual(view2.cam, { x: 212, y: 6 }, 'op85 uid=-1 targets the zoom-scaled scrolled point (852,390), clamped');
});

test('P1-09/P2 #15: op90 flashlight move animates; sc===null leaves sceneFx.flashlight untouched', () => {
  const view = fakeFieldView();
  const fx = makeSceneFx();
  rop6ApplyFieldOrCamEvent(fx, { k: 'field', op: 90, args: [1, 4] }, view);
  assert.equal(fx.flashlightAnim.toCx, 120, 'target = object centre on screen');
  assert.deepEqual({ cx: fx.flashlight.cx, cy: fx.flashlight.cy }, { cx: 10, cy: 20 }, 'not teleported');
  rop6StepSceneFx(fx, stepCtx(view));
  rop6StepSceneFx(fx, stepCtx(view));
  assert.deepEqual({ cx: fx.flashlight.cx, cy: fx.flashlight.cy }, { cx: 65, cy: 70 }, 'half-way after 2/4 steps');
  rop6StepSceneFx(fx, stepCtx(view));
  rop6StepSceneFx(fx, stepCtx(view));
  assert.deepEqual({ cx: fx.flashlight.cx, cy: fx.flashlight.cy }, { cx: 120, cy: 120 });
  assert.equal(fx.flashlightAnim.done, true);
  const fxNull = makeSceneFx();
  const before = fxNull.flashlight;
  rop6ApplyFieldOrCamEvent(fxNull, { k: 'field', op: 90, args: [999, 4] }, fakeFieldView());
  assert.equal(fxNull.flashlight, before, 'no target point: the flashlight object is unchanged (steps arg is never a pixel fallback)');
  assert.equal(fxNull.flashlightAnim, null);
});

// ---------------------------------------------------------------------------
// P1-10 + P1-11 (+ P2 #13): two-tap advance, backlog drag/chrome/leadId.
// ---------------------------------------------------------------------------

test('P1-10: rop6TapAdvanceText is two-tap (reveal while typing, advance when done)', () => {
  const calls = [];
  let done = false;
  const play = {
    typingState: () => (done ? { font: { budget: 0 } } : { font: { total: 10, curLine: 2 } }),
    keyProcPrint: () => calls.push('key'),
    stepTypingFrame: (o) => calls.push(['step', o]),
    advanceText: () => calls.push('advance'),
  };
  rop6TapAdvanceText(play);
  assert.deepEqual(calls, ['key', ['step', { pause: false }]], 'typing tap reveals only');
  done = true;
  rop6TapAdvanceText(play);
  assert.deepEqual(calls, ['key', ['step', { pause: false }], 'advance'], 'completed tap advances the line');
  const held = [];
  rop6TapAdvanceText({ keyProcPrint: () => { held.push('key'); return { held: true }; }, stepTypingFrame: () => held.push('step'), advanceText: () => held.push('advance') });
  assert.deepEqual(held, ['key', 'step'], 'no snapshot + held verdict = reveal only');
});

test('P1-11: backlog pointer-up drags by the ARRAY trail dy (and bare {dy}); small travel taps', () => {
  const drags = [];
  const taps = [];
  const screen = {
    dragBy: (d) => { drags.push(d); return { scroll: 3 }; },
    tap: (x, y) => { taps.push([x, y]); return { kind: 'noop' }; },
    window: () => ({ y0: 0 }),
    paintRows: () => [],
  };
  const ds = {};
  const base = { play: {}, ov: { screen, plan: null }, dp: { x: 1, y: 2 }, onDataset: (k, v) => { ds[k] = v; } };
  assert.equal(rop6HandleBacklogPointerUp({ ...base, trail: [{ y: 500 }, { y: 440 }] }), true);
  assert.deepEqual(drags, [1], 'dy=-60 (finger up) scrolls +1 line toward newer entries');
  assert.equal(ds.rop6Backlog, 'scroll:3');
  assert.equal(rop6HandleBacklogPointerUp({ ...base, trail: { dy: -120 } }), true);
  assert.deepEqual(drags, [1, 2]);
  assert.equal(rop6HandleBacklogPointerUp({ ...base, trail: [{ y: 0 }, { y: 5 }] }), true);
  assert.deepEqual(drags, [1, 2], 'travel <= 12px is a tap, not a drag');
  assert.deepEqual(taps, [[1, 2]]);
});

test('P1-11: paintBacklogOverlay paints Form-29 chrome [464,112] before content, voices over, then the scrollbar', () => {
  const src = readSrc('src/packs/rop6/host/frame-input.js');
  const at = (s) => src.indexOf(s);
  const chrome = at('for (const off of [464, 112])');
  const content = at('paintRoP6Backlog(rop6BacklogBctx()');
  const voice = at('voiceSpriteRect ?? r.voiceRect');
  const scrollbar = at('paintRoP6BacklogScrollbar(rop6BacklogBctx(), liveScreen)');
  assert.ok(chrome > -1 && content > chrome, 'chrome blits before paintRoP6Backlog paints the log');
  assert.ok(voice > content, 'voice icons paint over the content');
  assert.ok(scrollbar > voice, 'scrollbar thumb paints last, part of the overlay pass');
  const fills = [];
  const ctx = { last: '', setFill(n) { this.last = n; }, fillRect(...a) { fills.push([this.last, ...a]); }, text() {}, drawImage() {} };
  const thumb = paintRoP6BacklogScrollbar(ctx, { totalLines: () => 100, scroll: () => 0, maxScroll: () => 50 });
  assert.ok(thumb.thumb && fills.length === 1 && fills[0][0] === 'thumb', 'scrollbar thumb paints when content overflows');
  const draws = [];
  const vctx = { setFill() {}, fillRect() {}, text() {}, drawImage(...a) { draws.push(a); } };
  const plan = { dim: null, rules: [], rows: [{ voiceSpriteRect: { x: 1, y: 2 }, name: '', text: '' }] };
  const counts = paintRoP6Backlog(vctx, plan, { voice: () => ({}) });
  assert.equal(counts.voicesArt, 1);
  assert.deepEqual(draws[0].slice(1), [1, 2, 72, 72], 'voice art at the sprite rect (72px clone size)');
});

test('P1-11/P2 #13: rop6BacklogOpenFromTalk passes leadId gs.headSlot (same-character colour rule)', () => {
  assert.match(readSrc('src/packs/rop6/host/overlays.js'), /leadId: gs\?\.headSlot \?\? -1/u);
  let lead = 7;
  const rig = makeOverlaysRig({
    backlogLines: () => [{ speaker: 7, voice: -1, text: '안녕' }],
    gameSwitch: () => ({ headSlot: lead }),
  });
  assert.equal(rig.oh.backlogOpenFromTalk().opened, true);
  assert.equal(rig.hostState.overlays.backlog.screen.rows()[0].color, rop6BacklogNameColor(7, 7), 'lead 7 matches speaker 7');
  lead = 8;
  assert.equal(rig.oh.backlogOpenFromTalk().opened, true);
  assert.equal(rig.hostState.overlays.backlog.screen.rows()[0].color, rop6BacklogNameColor(7, 8), 'lead 8 falls to the OTHER rule');
  assert.notEqual(rop6BacklogNameColor(7, 7), rop6BacklogNameColor(7, 8));
});

// ---------------------------------------------------------------------------
// P1-12: identity-transform reset before the '본편' / '건너뛰기' labels.
// ---------------------------------------------------------------------------

test('P1-12: 건너뛰기 drawText runs right after setTransform(1,0,0,1,0,0) with shadow forwarded', () => {
  const events = [];
  const ctx2d = {
    fillStyle: '', save() {}, restore() {},
    setTransform(...a) { events.push(['transform', ...a]); },
    fillRect() {},
  };
  const host = {
    ctx2d, canvas: { width: 1280, height: 768 },
    fetchForm: () => ({ st: 'ready', bytes: blob(1), form: parseRoP6Form(blob(1), { formIndex: 1 }) }),
    infoBytes: () => INFO,
    ensureSprite: () => ({ st: 'loading' }),
    fontReady: () => true,
    drawText: (d) => events.push(['drawText', d]),
    fallbackText: () => events.push(['fallback']),
  };
  rop6PaintTalkControls(host, { mount: null, autoOn: false, tick: 0 });
  const at = events.findIndex((e) => e[0] === 'drawText' && e[1].text === '건너뛰기');
  assert.ok(at > 0, 'skip label drawn through host.drawText');
  assert.deepEqual(events[at - 1], ['transform', 1, 0, 0, 1, 0, 0], 'identity reset immediately before the label');
  assert.equal(events[at][1].shadow, ROP6_TALK_SKIP_STYLE.shadow, 'op shadow forwarded');
  const ops = rop6TalkSkipLabelOps({ _sgSkipBut: { x: 1190, y: 729, w: 82, h: 52 } });
  assert.equal(ops[0].str, '건너뛰기');
  assert.equal(ops[0].shadow, ROP6_TALK_SKIP_STYLE.shadow);
});

test('P1-12: 본편 drawText is preceded by the identity-transform reset', () => {
  const src = readSrc('src/packs/rop6/render/ui-art-host.js');
  const at = src.indexOf("text: '본편'");
  assert.ok(at > 0, '본편 label present');
  const before = src.slice(Math.max(0, at - 600), at);
  assert.match(before, /setTransform\(1, 0, 0, 1, 0, 0\)/u, 'identity reset before the 본편 drawText');
  assert.match(before, /ctx2d\.save\(\)/u);
  assert.match(readSrc('src/packs/rop6/render/ui-art-host.js'), /rop6TalkSkipLabelOps\(\{ \[sp\.cell\]: sr \}\)/u, 'skip ops built in rop6PaintTalkControls from sp.cell');
});

// ---------------------------------------------------------------------------
// P1-13: kind-3 form art indexing, banner completion marker, shadow lane,
// Form-6/29/32 prefetch.
// ---------------------------------------------------------------------------

test('P1-13: rop6CachedFormArt indexes kind-3 Sprite leaves in slotsByName/slotsByOff', () => {
  const form = parseRoP6Form(blob(5), { formIndex: 5 });
  const art = rop6CachedFormArt({ st: 'ready', form, bytes: blob(5) }, INFO);
  assert.ok(art, 'Form 6 art cached');
  const kind3 = [...art.byName.values()].filter((e) => e.kind === 3);
  assert.ok(kind3.length > 0, 'Form 6 carries kind-3 leaves');
  for (const e of kind3) {
    const slots = art.slotsByName.get(e.name);
    assert.equal(slots?.length, 1, `${e.name} indexed as a single-sprite slot list`);
    assert.equal(art.slotsByOff.get(e.offset), slots, `${e.name} shares the slotsByOff entry`);
    assert.ok(Number.isInteger(slots[0].set) && Number.isInteger(slots[0].data), `${e.name} slot carries set/data`);
  }
  const comp = art.byName.get('_sprMissionComp');
  if (comp && comp.kind === 3) assert.equal(art.slotsByName.get('_sprMissionComp')?.length, 1, '_sprMissionComp resolves through slotsByName');
});

test('P1-13: bannerOps shows _sprMissionComp iff flag!==0 && 0<=state<3; paintOverlayBanner includes the cell', () => {
  const cells = {
    _sgMissionBack: { x: 0, y: 0, w: 10, h: 10 }, _pnlMissionName: { x: 0, y: 20, w: 10, h: 10 },
    _pnlMapName: { x: 0, y: 40, w: 10, h: 10 }, _sprMissionComp: { x: 5, y: 5, w: 6, h: 6 },
  };
  const has = (banner) => bannerOps(banner, cells, { label: 'L', mapName: 'M' }).some((o) => String(o.label || '').includes('_sprMissionComp'));
  assert.equal(has({ state: 0, flag: 1, alpha: 80 }), true);
  assert.equal(has({ state: 2, flag: 1, alpha: 80 }), true);
  assert.equal(has({ state: 0, flag: 0, alpha: 80 }), false, 'flag 0 hides the completion sprite');
  assert.equal(has({ state: 3, flag: 1, alpha: 80 }), false, 'state 3 hides it');
  const mapOp = bannerOps({ state: 0, flag: 0, alpha: 80 }, cells, { label: 'L', mapName: 'M' }).find((o) => o.str === 'M');
  assert.ok(mapOp && mapOp.shadow !== undefined, 'map-name op carries its shadow ink');
  assert.match(readSrc('src/packs/rop6/host/overlays.js'), /'_sgMissionBack', '_pnlMissionName', '_pnlMapName', '_sprMissionComp'/u, 'rop6PaintOverlayBanner cells include _sprMissionComp');
  const overlaySrc = readSrc('src/packs/rop6/host/overlays.js');
  const mapMissions = overlaySrc.match(/'map-mission':/gu)?.length ?? 0;
  assert.equal(mapMissions, 1, 'single map-mission surface handler');
  const goalShows = overlaySrc.match(/'goal-show':/gu)?.length ?? 0;
  assert.equal(goalShows, 0, 'goal-show adds no duplicate banner lane');
});

test('P1-13 banner dispatch mounts Form 6 only for a changed type-zero goal or map-mission', () => {
  const run = (events) => {
    let sent = false;
    const rig = makeOverlaysRig({
      events: () => {
        if (sent) return [];
        sent = true;
        return events;
      },
    });
    rig.oh.surfacesFrame();
    return rig;
  };
  const bannerOf = (rig) => rig.hostState.overlays.banner?.banner ?? null;

  const changed = run([{
    k: 'goal', op: 223, goalIdx: 4, idx: 9, goal: { goalBit: true, type: 0 },
  }]);
  assert.deepEqual(
    { goalIdx: bannerOf(changed)?.goalIdx, flag: bannerOf(changed)?.flag },
    { goalIdx: 4, flag: 1 },
    'goalIdx wins over idx and op223 sets the complete flag',
  );
  const byIdx = run([{
    k: 'goal', op: 220, idx: 3, goal: { goalBit: true, type: 0 },
  }]);
  assert.deepEqual(
    { goalIdx: bannerOf(byIdx)?.goalIdx, flag: bannerOf(byIdx)?.flag },
    { goalIdx: 3, flag: 0 },
    'idx is the fallback and op220 clears the complete flag',
  );

  const refused = [
    [{ k: 'goal', op: 220, goalIdx: 5, goal: { goalBit: true, type: 1 } }],
    [{ k: 'goal', op: 220, goalIdx: 5, goal: { goalBit: false, type: 0 } }],
    [{ k: 'goal', op: 220, goalIdx: 5 }],
    [{ k: 'goal-show', idx: 6 }],
  ];
  for (const events of refused) {
    const rig = run(events);
    assert.equal(bannerOf(rig), null, 'a refused banner event mounts nothing');
    assert.deepEqual(rig.hostState.overlays.queue.banner, [], 'a refused banner event queues nothing');
  }

  const shown = run([{ k: 'map-mission', idx: 7 }, { k: 'goal-show', idx: 8 }]);
  assert.deepEqual(
    { goalIdx: bannerOf(shown)?.goalIdx, flag: bannerOf(shown)?.flag },
    { goalIdx: 7, flag: 0 },
    'map-mission mounts once and the goal-show notification does not remount',
  );
});

test('P1-13: shadow forwards op -> host.drawText -> paintRoP6DeviceText offset pass', () => {
  const calls = [];
  const host = {
    ctx2d: { save() {}, restore() {}, setTransform() {}, fillRect() {}, fillStyle: '' },
    canvas: { width: 1280, height: 768 },
    fetchForm: () => ({ st: 'loading' }), infoBytes: () => INFO,
    drawText: (d) => { calls.push(d); return { glyphs: 0, box: null, text: d.text }; },
  };
  rop6PaintTalkExtraOverlay(host, {
    formIdx: 5, tick: 0,
    ops: [{ t: 'text', str: 'S', x: 0, y: 0, maxW: 10, align: 0x12, color: 0xffffffff, alpha: 100, shadow: 0xff000000, slot: 0 }],
  });
  assert.equal(calls[0]?.shadow, 0xff000000, 'o.shadow forwarded to drawText');
  const fills = [];
  const ctx = {
    save() {}, restore() {}, fillText(ch, x, y) { fills.push([this.fillStyle, ch, x, y]); },
    fillStyle: '', font: '', textAlign: '', textBaseline: '', globalAlpha: 1,
  };
  const plan = { lines: [{ width: 10, glyphs: [{ cp: 65, x: 0, w: 10, color: null }] }], blockLines: 1 };
  const r = paintRoP6DeviceText(ctx, plan, { slot: 0, x: 0, y: 0, align: 0x11, fill: 0xffffffff, sx: 1, sy: 1, shadow: 0xff112233 });
  assert.equal(r.glyphs, 1, 'shadow pass never counts as ink');
  assert.equal(fills.length, 2, 'one shadow + one ink fill per glyph');
  assert.notEqual(fills[0][0], fills[1][0], 'shadow ink paints first (offset pass under the glyph)');
  assert.ok(fills[0][2] > fills[1][2] && fills[0][3] > fills[1][3], 'shadow offset by +1 design px');
});

test('P1-13: assets-prefetch warms Form 6/29/32 blobs at activation', () => {
  const src = readSrc('src/packs/rop6/host/assets-prefetch.js');
  assert.match(src, /ROP6_ACTIVATE_FORM_BLOBS = Object\.freeze\(\[5, 28, 31\]\)/u, 'blob indices 5/28/31 = Forms 6/29/32');
  assert.match(src, /h\.rop6FetchForm\(n\)/u, 'activation fetches each warm blob');
});

// ---------------------------------------------------------------------------
// P1-14: op71 second text at u32@20, two-line mono join (boot + overlays).
// P1-15: op180/op181 field-shake arm/reset.
// ---------------------------------------------------------------------------

test('P1-14: ROP6_OPCODES[71] reads the second text index at offset 20 (u32@20)', () => {
  const row = ROP6_OPCODES[71];
  assert.ok(row, 'op71 defined');
  assert.ok(row.av.some((a) => a[0] === 'u32' && a[1] === 20), 'second string operand is u32@20');
  assert.match(row.h, /u32@20/u);
});

test('P1-14: op71 two-line mono is joined in overlays (behaviour) and boot (dispatch source)', () => {
  let frames = 0;
  const rig = makeOverlaysRig({
    events: () => (frames++ === 0 ? [{ k: 'mono-show', lines: ['첫째 줄', '둘째 줄'], params: [], win: 2 }] : []),
  });
  rig.oh.surfacesFrame();
  assert.equal(rig.hostState.overlays.mono?.mono?.text, '첫째 줄\n둘째 줄', 'lines.join("\\n") keeps line 2');
  assert.match(readSrc('src/packs/rop6/host/boot.js'), /lines\.join\('\\n'\)/u, 'boot mono-show dispatch joins lines');
  assert.match(readSrc('src/packs/rop6/host/overlays.js'), /e6\.lines\.join\('\\n'\)/u, 'overlays mono-show joins lines');
});

test('P1-15: op180 field-shake [1, s16@12] arms and op181 [0,0] resets (sceneFx + fieldView)', () => {
  const vmSrc = readSrc('src/packs/rop6/core/vm.js');
  assert.match(vmSrc, /k: 'field-shake', args: \[1, s16\(cmdU16\(cmd, 12\)\)\]/u, 'op180 emit');
  assert.match(vmSrc, /k: 'field-shake', args: \[0, 0\]/u, 'op181 emit');
  const fx = makeSceneFx();
  const view = fakeFieldView();
  rop6ApplyFieldOrCamEvent(fx, { k: 'field-shake', args: [1, 7] }, view);
  assert.deepEqual(fx.fieldShake, { on: true, x: 7, y: 7 });
  assert.deepEqual(view.shake, { on: true, x: 7, y: 7 });
  rop6ApplyFieldOrCamEvent(fx, { k: 'field-shake', args: [0, 0] }, view);
  assert.deepEqual(fx.fieldShake, { on: false, x: 0, y: 0 }, 'reset clears sceneFx.fieldShake');
  assert.deepEqual(view.shake, { on: false, x: 0, y: 0 }, 'reset clears fieldView.shake');
});

// ---------------------------------------------------------------------------
// P2 #11/#12/#16: op198 tutorial-run, scenePlan fades + scene.js
// centering, decode budget split, transport abort forwarding, audio probe.
// ---------------------------------------------------------------------------

test('P2 #11: op198 emits tutorial-run [0x17] before the Extra unlock save', () => {
  const vmSrc = readSrc('src/packs/rop6/core/vm.js');
  assert.match(vmSrc, /ctx\.emit\(\{ k: 'tutorial-run', args: \[0x17\] \}\)/u);
  const at = vmSrc.indexOf("k: 'tutorial-run', args: [0x17]");
  const saveAt = vmSrc.indexOf("k: 'save', auto: false, saveCase: 2", at);
  assert.ok(at > -1 && saveAt > at, 'Tutorial::Run(0x17) precedes the op116-shape save');
});

test('P2 #12: scenePlan fades ride roP6FadeStageOps; scene.js centres cutins/focuslines and forwards text opts', () => {
  const live = [{ rec: { op: 159, c1: 10, c2: 20, c3: 30 }, flag: 1, level: 50 }, null];
  assert.deepEqual(roP6FadeStageOps(live)[0].draw, { rgb: [10, 20, 30], alpha: 50 });
  const fadePlan = planRoP6Scene({ fades: live });
  const f0 = fadePlan.ops.find((o) => o.op === 'fade' && o.phase === 0);
  assert.deepEqual({ alpha: f0.alpha, rgb: f0.rgb }, { alpha: 50, rgb: [10, 20, 30] }, 'raw live fades convert through the stage ops');
  assert.match(readSrc('src/packs/rop6/host/boot.js'), /fades: roP6FadeStageOps\(sceneFx\.fades\)/u, 'scenePlan passes the stage fades');
  const cutin = planRoP6Scene({ viewW: 1280, viewH: 768, cutins: [{ imgSet: 5, imgIdx: 2, slot: 1 }] }).ops.find((o) => o.op === 'cutin');
  assert.deepEqual(
    { set: cutin.req.set, img: cutin.req.img, x: cutin.req.x, y: cutin.req.y, centered: cutin.req.centered },
    { set: 5, img: 2, x: 640, y: 314, centered: true },
    'cutin centred by scene.js (slot 1 -> -70)',
  );
  const focus = planRoP6Scene({ viewW: 1280, viewH: 768, eff1: [{ op: 'sprite', set: 9, motion: 0 }] }).ops.find((o) => o.op === 'eff1');
  assert.deepEqual({ x: focus.req.x, y: focus.req.y }, { x: 640, y: 384 }, 'positionless effect sprites centre in scene.js');
  const text = planRoP6Scene({ texts: [{ bytes: 'hi', x: 1, y: 2, align: 0, opts: { allowTags: true } }] }).ops.find((o) => o.op === 'text');
  assert.deepEqual(text.opts, { allowTags: true }, 'text opts ride the scene op into the layout call');
});

test('P2 #16: decode-client splits budgetBytes per worker (URL + init message); worker reads both lanes', () => {
  const made = [];
  class FakeWorker {
    constructor(url) { this.url = String(url); this.messages = []; made.push(this); }
    postMessage(m) { this.messages.push(m); }
    terminate() { this.terminated = true; }
  }
  const client = createRoP6DecodeClient({
    mode: 'auto', workerUrl: 'decode-worker.js', WorkerCtor: FakeWorker, workers: 2,
    coreOpts: { budgetBytes: 1000 }, setTimer: () => 0, clearTimer: () => {},
  });
  assert.equal(made.length, 2);
  for (const w of made) assert.match(w.url, /budgetBytes=500/u, 'each worker URL carries its 1000/2 slice');
  for (const w of made) w.onmessage({ data: { ready: true } });
  assert.equal(client.mode(), 'worker');
  for (const w of made) {
    const init = w.messages.find((m) => m.op === 'init');
    assert.equal(init?.coreOpts?.budgetBytes, 500, 'init message carries the slice');
  }
  client.terminate();
  const workerSrc = readSrc('src/packs/rop6/resources/decode-worker.js');
  assert.match(workerSrc, /budgetBytesOf\(params\.get\('budgetBytes'\)/u, 'worker reads the URL budget at startup');
  assert.match(workerSrc, /createRoP6DecodeCore\(budgetBytes \? \{ budgetBytes \} : \{\}\)/u);
});

class FakeSignal {
  constructor() { this.aborted = false; this.reason = null; this.listeners = new Set(); }
  addEventListener(t, h) { if (t === 'abort') this.listeners.add(h); }
  removeEventListener(t, h) { if (t === 'abort') this.listeners.delete(h); }
  abortNow() {
    this.aborted = true;
    this.reason = Object.assign(new Error('aborted'), { name: 'AbortError' });
    for (const h of [...this.listeners]) h();
  }
}

test('P2 #16: asset-transport forwards an external AbortSignal onto the fetch signal and detaches listeners', async () => {
  const seen = [];
  const okFetch = async (url, init) => {
    seen.push(init);
    return {
      status: 206,
      headers: { get: (n) => (n === 'content-range' ? 'bytes 0-3/4' : null) },
      arrayBuffer: async () => new Uint8Array([1, 2, 3, 4]).buffer,
    };
  };
  const sigOk = new FakeSignal();
  const frOk = createRoP6RangeFetch({ base: 'https://example.test/a/', fetchImpl: okFetch, timeoutMs: 0, win: null });
  const got = await frOk('x.bin', 0, 4, { signal: sigOk });
  assert.deepEqual([...got.bytes], [1, 2, 3, 4]);
  assert.ok(seen[0]?.signal && seen[0].signal !== sigOk, 'fetch sees the forwarding controller signal, not the external one');
  assert.equal(sigOk.listeners.size, 0, 'forwarding listener detached after success');
  const sigAbort = new FakeSignal();
  const frHang = createRoP6RangeFetch({ base: 'https://example.test/a/', fetchImpl: () => new Promise(() => {}), timeoutMs: 0, win: null });
  const pending = frHang('y.bin', 0, 4, { signal: sigAbort });
  sigAbort.abortNow();
  await assert.rejects(pending, /aborted/u, 'external abort races the hanging fetch');
  assert.equal(sigAbort.listeners.size, 0, 'forwarding listener detached after abort');
});

function makeAudioEnv(policy) {
  const byId = new Map();
  const plays = [];
  class FakeMedia {
    constructor() {
      this.attrs = new Map(); this.listeners = new Map(); this.kids = [];
      this.paused = true; this.ended = false; this.muted = false; this.volume = 1; this.loads = 0; this._id = '';
    }
    set id(v) { this._id = v; byId.set(v, this); }
    get id() { return this._id; }
    setAttribute(k, v) { this.attrs.set(k, String(v)); }
    getAttribute(k) { return this.attrs.has(k) ? this.attrs.get(k) : null; }
    removeAttribute(k) { this.attrs.delete(k); }
    addEventListener(t, f) { if (!this.listeners.has(t)) this.listeners.set(t, []); this.listeners.get(t).push(f); }
    removeEventListener(t, f) { const a = this.listeners.get(t) || []; const i = a.indexOf(f); if (i >= 0) a.splice(i, 1); }
    fire(t) { for (const f of [...(this.listeners.get(t) || [])]) f({ type: t }); }
    appendChild(c) { this.kids.push(c); }
    load() { this.loads += 1; }
    play() {
      plays.push(this.getAttribute('src'));
      if (policy === 'reject') return Promise.reject(Object.assign(new Error('blocked'), { name: 'NotAllowedError' }));
      if (typeof policy === 'function') return policy(this);
      if (policy === 'pending') return new Promise(() => {});
      this.paused = false;
      return Promise.resolve();
    }
    pause() { this.paused = true; }
  }
  const doc = {
    body: new FakeMedia(),
    getElementById: (id) => byId.get(id) || null,
    createElement: () => new FakeMedia(),
    addEventListener: () => {},
  };
  const win = {
    HTMLMediaElement: FakeMedia,
    Audio: () => new FakeMedia(),
    navigator: { vibrate: () => true },
    addEventListener: () => {},
  };
  return { doc, win, byId, plays };
}

test('Pack 6 audio dispose cancels in-flight probes before their promises settle', async () => {
  const completions = [];
  const env = makeAudioEnv(() => new Promise((resolve, reject) => completions.push({ resolve, reject })));
  const host = createRoP6AudioHost(env);
  host.unlock();
  const channels = [...host.live.keys()];
  assert.equal(channels.length, ROP6_AUDIO_CHANNEL_IDS.length);
  assert.equal(completions.length, channels.length);
  host.dispose();
  assert.equal(host.live.size, 0);
  const attached = channels.flatMap((el) => [...el.listeners.values()]).flat().length;
  for (const [i, task] of completions.entries()) {
    if (i % 2) task.reject(new Error('late play failure'));
    else task.resolve();
  }
  await flush();
  assert.deepEqual({ attached, recreated: host.live.size }, { attached: 0, recreated: 0 });
});

test('Pack 6 audio hands an unlocking channel to a real clip without a stale retry', async () => {
  let failProbe;
  const env = makeAudioEnv((el) => {
    if (el.id === ROP6_AUDIO_CHANNEL_IDS[0] && el.getAttribute('src') === ROP6_SILENT_WAV) {
      return new Promise((_, reject) => { failProbe = reject; });
    }
    return Promise.resolve();
  });
  const host = createRoP6AudioHost(env);
  host.unlock();
  const el = env.doc.getElementById(ROP6_AUDIO_CHANNEL_IDS[0]);
  el.setAttribute('src', 'music.wav');
  await el.play();
  failProbe(new Error('late play failure'));
  await flush();
  host.unlock();
  assert.equal(env.plays.length, ROP6_AUDIO_CHANNEL_IDS.length + 1, 'late failure must not restart idle channels');
  assert.equal(el.getAttribute('src'), 'music.wav');
  assert.equal(el.muted, false);
  assert.equal(host.live.get(el).want, true);
  assert.equal(el.listeners.get('error').length, 1, 'only the real error listener remains');
  host.dispose();
});

test('P2 #16: audio unlock probe survives play() rejection and error events (cleanup + re-arm)', async () => {
  const rejected = makeAudioEnv('reject');
  const hostA = createRoP6AudioHost({ doc: rejected.doc, win: rejected.win });
  hostA.unlock();
  await flush();
  const first = rejected.plays.filter((s) => s === ROP6_SILENT_WAV).length;
  assert.equal(first, ROP6_AUDIO_CHANNEL_IDS.length, 'every idle channel probed once');
  const el0 = rejected.doc.getElementById(ROP6_AUDIO_CHANNEL_IDS[0]);
  assert.equal(el0.getAttribute('src'), null, 'rejected probe cleans its silent source');
  assert.equal(el0.muted, false, 'rejected probe unmutes');
  hostA.unlock();
  await flush();
  assert.equal(rejected.plays.filter((s) => s === ROP6_SILENT_WAV).length, first * 2, 'failed probe re-arms unlocked for the next gesture');

  const pending = makeAudioEnv('pending');
  const hostB = createRoP6AudioHost({ doc: pending.doc, win: pending.win });
  hostB.unlock();
  const elb = pending.doc.getElementById(ROP6_AUDIO_CHANNEL_IDS[0]);
  assert.equal(elb.getAttribute('src'), ROP6_SILENT_WAV, 'probe pending carries the silent WAV');
  assert.equal((elb.listeners.get('error') || []).length, 2, 'permanent + probe error listeners attached');
  elb.fire('error');
  assert.equal(elb.getAttribute('src'), null, 'error event runs the same cleanup');
  assert.equal((elb.listeners.get('error') || []).length, 1, 'probe error listener detached, permanent one stays');
  elb.fire('error');
  assert.equal(elb.getAttribute('src'), null, 'second error is a no-op, never a throw');
  await flush();
});

test('banner gate holds big-goal waits until the banner retires and releases to delay', async () => {
  const cases = [
    { block: 85005, goalIdx: 131, state: 1, type: 0, hold: true },
    { block: 17035, goalIdx: 21, state: 2, type: 0, hold: true },
    { block: 45013, goalIdx: 72, state: 2, type: 1, hold: false },
  ];
  for (const spec of cases) {
    let bannerActive = spec.hold;
    const loop = await makeLoop(memStorage(), { holdMotionParks: true, goalBannerActive: () => bannerActive });
    loop.startBlock(spec.block);
    let goal = null;
    for (let i = 0; i < 12 && !goal; i += 1) {
      loop.tick();
      goal = loop.events().find((e) => e.k === 'goal') ?? null;
    }
    assert.ok(goal, `block ${spec.block} reaches its goal within 12 ticks`);
    assert.equal(goal.goalIdx, spec.goalIdx, `block ${spec.block} goal index`);
    assert.equal(goal.goal.state, spec.state, `block ${spec.block} goal state`);
    assert.equal(goal.goal.type, spec.type, `block ${spec.block} goal type`);
    if (spec.hold) {
      assert.ok(loop.waits().includes('goal'), `block ${spec.block} parks on goal`);
      for (let i = 0; i < 3; i += 1) {
        assert.ok(loop.tick().waits.includes('goal'), `block ${spec.block} goal wait holds`);
      }
      bannerActive = false;
      const released = loop.tick();
      assert.ok(!released.waits.includes('goal'), `block ${spec.block} goal releases with the banner`);
      assert.ok(released.waits.includes('delay'), `block ${spec.block} releases to delay`);
    } else {
      const next = loop.tick();
      assert.ok(!next.waits.includes('goal'), 'small goal does not hold');
      assert.ok(loop.events().some((e) => e.k === 'print'), 'text follows the small goal next tick');
      assert.ok(next.waits.includes('text'), 'text park follows the small goal');
    }
  }
});

test('host small label for goal 72 mounts no banner and leaves after 75 ticks', () => {
  let sent = false;
  const goalEvent = { k: 'goal', op: 223, goalIdx: 72, goal: { type: 1, goalBit: true, idx: 72, state: 2 } };
  const rig = makeOverlaysRig({
    events: () => { if (sent) return []; sent = true; return [goalEvent]; },
  }, { rop6Txt: { advance: () => () => 20, space: () => 8 } });
  rig.oh.surfacesFrame();
  const rows = rig.hostState.overlays.smallGoals?.rows ?? [];
  assert.equal(rows.length, 1, 'one small-goal row shows');
  const row = rows[0];
  assert.equal(row.idx, 72);
  assert.equal(row.complete, true, 'state 2 marks the label complete');
  assert.equal(row.top, 120);
  assert.ok(row.width > 55, `measured background width exceeds the pad (${row.width})`);
  assert.equal(row.text, getRoP6Text(TABLES, getRoP6Cell(TABLES, 16, 72, 0)), 'label uses the real SET_16 row');
  assert.ok(!rig.hostState.overlays.banner, 'small goal mounts no big banner');
  assert.deepEqual(rig.hostState.overlays.queue.banner, [], 'small goal queues no big banner');
  for (let i = 0; i < 74; i += 1) rig.oh.surfacesFrame();
  assert.equal(rig.hostState.overlays.smallGoals?.rows?.length, 1, 'row still shows after 74 ticks');
  rig.oh.surfacesFrame();
  assert.equal(rig.hostState.overlays.smallGoals, null, 'row leaves after 75 ticks');
});
