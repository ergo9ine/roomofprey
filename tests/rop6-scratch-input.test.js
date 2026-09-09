// P6-B004 audit repairs: execute the actual Pack-6 pointer, guest-frame and
// release closures with the production scratch model. Native __Update samples
// the latest TMove once per draw (@0x1f9ac6, 0x1f9826), never stamps TUp and
// never flushes at release/cancel; cflInputSingleTouchParser::ProcIncomingTouchEvent
// (@0x27b75c) tracks ONE touch id (+0xc) and drops a foreign id before mask/coords.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { createRoP6Minigame } from '../src/render/rop6/minigame.js';

const source = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
const area = { x: 363, y: 236, w: 548, h: 300 };
const cancel = { x: 950, y: 600, w: 100, h: 60 };
const section = (from, to, startAt = 0) => {
  const start = source.indexOf(from, startAt);
  const end = source.indexOf(to, start);
  assert.ok(start >= 0 && end > start, `${from} .. ${to}`);
  return source.slice(start, end);
};

function fixture(game = 'scratch') {
  const machine = createRoP6Minigame({ game, key: 0, win: 302, lose: 303 });
  const model = machine.state;
  const calls = [];
  const paints = [];
  const listeners = new Map();
  const canvas = { dataset: {}, addEventListener(type, fn) {
    if (!listeners.has(type)) listeners.set(type, []);
    listeners.get(type).push(fn);
  }, removeEventListener() {} };
  let ctx;
  const play = { verdictState: () => ({ minigame: model.done ? null : { game: model.game } }), waits: () => model.done ? [] : ['minigame'] };
  const snapshot = () => {
    if (model.done) return null;
    ctx.rop6MgScratchRaster = model.scratchRaster;
    return { game: model.game, done: model.done, ...model.read?.() };
  };
  ctx = vm.createContext({ canvas, play, mode: 'play', gate: { isCurrent: () => true }, token: 1,
    rop6GuestInputAllowed: () => true, // [p6-HL] P6-C14 host predicate the pp-down/up lanes call (not stopped, not modal); this suite samples the live scratch stream
    pointerDown: null, canvasPoint: (ev) => ({ x: ev.x, y: ev.y }), rop6ToDesign: (p) => p,
    rop6QtKinds: new Set(), rop6QtLiveKind: () => null, rop6QtDownFed: false,
    ROP6_MG_FORM: { scratch: 10 }, rop6MgScratchRaster: null,
    rop6MgMount: () => ({}), rop6MgRect: (mount, name) => name === 'm_pnlScratchArea' ? area : cancel,
    rop6MgSnapshot: snapshot,
    rop6MgFeed: (name, ...args) => { calls.push({ name, args }); (machine[name] ?? model[name])?.(...args); },
    rop6UiSoundLinked() {}, rop6MgWasLive: false, rop6MgTerminal: null,
    rop6DsSet: (key, value) => { canvas.dataset[key] = value; }, rop6MgPublish() {},
    rop6MgPaint: () => paints.push(model.scratchRaster?.average() ?? 0),
  });
  vm.runInContext(section('let rop6MgScratchPointer = null;', 'const rop6MgTapAt ='), ctx);
  const rop6Start = source.indexOf('const rop6MgScratchDown =');
  vm.runInContext(section('const onPointerUp = (ev) => {', "canvas.addEventListener('pointerdown', onPointerDown);", rop6Start)
    + "\ncanvas.addEventListener('pointerup', onPointerUp);", ctx);
  vm.runInContext(section('let rop6PpTrail = null;', '// [p6-EP] the episode list finger:'), ctx);
  const frame = () => vm.runInContext(section('// [p6-MG] MG1 frame:', '// [p6-TL] TL1 frame:'), ctx);
  const dispatch = (type, x, y, extra = {}) => {
    const ev = { x: area.x + x, y: area.y + y, pointerType: 'mouse', buttons: 1, ...extra };
    for (const fn of listeners.get(type) || []) fn(ev);
  };
  return { model, calls, paints, canvas, dispatch, frame, ctx };
}

test('held scratch updates and paints before lift, sampling only the latest move per guest frame', () => {
  const f = fixture();
  f.dispatch('pointerdown', 50, 50);
  f.frame();
  assert.equal(f.model.scratchRaster.average(), 0, 'native TDown 0x42 does not set BeenTouchMove 0x80');
  f.dispatch('pointermove', 30, 100);
  f.dispatch('pointermove', 50, 250);
  f.frame();
  assert.deepEqual(f.calls.filter((c) => c.name === 'scratchMove').map((c) => c.args), [[50, 250]]);
  assert.ok(Math.abs(f.model.scratchRaster.average() - 22.799705505371094) < 0.0001, 'real THEATER 200px stroke before lift');
  assert.equal(f.paints.at(-1), f.model.scratchRaster.average());
  const version = f.model.scratchRaster.version;
  f.frame();
  f.dispatch('pointerup', 90, 290); // release position itself is not a TMove
  assert.equal(f.model.scratchRaster.version, version, 'no idle/release dab or trail replay');
  assert.equal(f.canvas.dataset.rop6MinigameTap, 'minigame:scratch:moves:1');
});

test('pointercancel defers the queued move to the next guest frame without adding a release dab', () => {
  const f = fixture();
  f.dispatch('pointerdown', 50, 50);
  f.dispatch('pointermove', 50, 150);
  f.frame();
  const before = f.model.scratchRaster.average();
  assert.ok(before > 0, 'the first guest frame painted the first move');
  f.dispatch('pointermove', 50, 250);
  f.dispatch('pointercancel', 99, 299);
  assert.equal(f.model.scratchRaster.average(), before, 'native cancelActiveTouches dabs nothing at the interruption');
  f.frame();
  const after = f.model.scratchRaster.average();
  assert.ok(after > before, 'the next guest frame samples the queued move (@0x1f9ac6)');
  assert.equal(f.paints.at(-1), after);
  assert.equal(f.model.done, false, 'interruption does not invoke the game cancel button');
  f.dispatch('pointermove', 498, 250);
  f.frame();
  assert.equal(f.model.scratchRaster.average(), after, 'the retired finger never rubs again');
});

test('a held scratch continues past 128 pointer samples and paints the far tile', () => {
  const f = fixture();
  f.dispatch('pointerdown', 50, 50);
  for (let i = 0; i < 140; i += 1) {
    f.dispatch('pointermove', 50, 50);
    f.frame();
  }
  assert.equal(f.model.scratchRaster.percentages()[1], 0);
  f.dispatch('pointermove', 498, 250);
  f.frame();
  assert.equal(f.calls.filter((c) => c.name === 'scratchMove').length, 141);
  assert.ok(f.model.scratchRaster.percentages()[1] > 0, 'the stream beyond the old cap reaches tile1');
});

test('a standalone tap and a release-only displacement never scratch', () => {
  const f = fixture();
  f.dispatch('pointerdown', 50, 50);
  f.dispatch('pointerup', 50, 250);
  assert.equal(f.model.scratchRaster.average(), 0);
  assert.equal(f.calls.filter((c) => c.name === 'scratchMove').length, 0);
});

test('the scratch cancel button still requires release inside and fires the lose script once', () => {
  const f = fixture();
  const x = cancel.x - area.x + 10;
  const y = cancel.y - area.y + 10;
  f.dispatch('pointerdown', x, y);
  f.dispatch('pointerup', x, y);
  assert.equal(f.model.verdictScp, 303);
  assert.equal(f.calls.filter((c) => c.name === 'cancel').length, 1);
  assert.equal(f.model.scratchRaster.average(), 0);
});

test('a held win keeps the completing finger release from entering the resumed scene', () => {
  const f = fixture();
  f.dispatch('pointerdown', -10, 20);
  for (let y = 20; y <= 280 && !f.model.done; y += 20) {
    f.dispatch('pointermove', 558, y); f.frame();
    f.dispatch('pointermove', -10, y); f.frame();
  }
  assert.equal(f.model.verdictScp, 302);
  const version = f.model.scratchRaster.version;
  // The actual onPointerUp closure returns before any field/title handler.
  // Those handlers deliberately have no fixtures here, so fallthrough fails.
  f.dispatch('pointerup', 50, 150);
  assert.equal(f.model.scratchRaster.version, version);
  assert.equal(f.canvas.dataset.rop6Fire, 'tap:minigame:scratch:done');
});

test('other minigames and unheld mouse movement never enter the scratch stream', () => {
  const f = fixture('rollNumber');
  f.dispatch('pointerdown', 50, 50);
  f.dispatch('pointermove', 50, 250);
  assert.equal(f.calls.length, 0);
  const s = fixture();
  s.dispatch('pointerdown', 50, 50);
  s.dispatch('pointermove', 50, 250, { buttons: 0 });
  s.frame();
  assert.equal(s.model.scratchRaster.average(), 0);
});

// A-01: native __Update runs only from OnDraw (@0x1f9ac6). Two complete rubs
// that happen between guest frames reveal nothing; the first draw samples only
// the LATEST accepted down/move (native two-strokes-after-frame: tile0=0,
// tile1=45.59941%).
test('two completed strokes between guest frames reveal nothing until one frame samples only the latest', () => {
  const f = fixture();
  for (const x of [50, 498]) {
    f.dispatch('pointerdown', x, 50);
    f.dispatch('pointermove', x, 250);
    f.dispatch('pointerup', x, 250);
  }
  assert.deepEqual(f.model.scratchRaster.percentages(), [0, 0], 'no guest frame drew either stroke');
  assert.equal(f.model.done, false);
  assert.equal(f.model.verdictScp, null);
  f.frame();
  const pct = f.model.scratchRaster.percentages();
  assert.equal(pct[0], 0, 'the superseded first stroke is never sampled (native two-strokes-after-frame tile0=0)');
  assert.ok(Math.abs(pct[1] - 45.59941101074219) < 0.01, `only the latest stroke reaches tile 1 (${pct[1]})`);
});

// A-01: eleven separate horizontal rubs with zero guest frames never win
// (native frame-less-win-before-frame: both tiles 0, state 0); the first draw
// samples only the last stroke (~19.7212% per tile, still state 0).
test('a frame-less scratch sequence earns no win; the first guest frame samples only the latest stroke', () => {
  const f = fixture();
  for (let y = 20; y <= 220; y += 20) {
    f.dispatch('pointerdown', -10, y);
    f.dispatch('pointermove', 558, y);
    f.dispatch('pointerup', 558, y);
  }
  assert.equal(f.model.done, false, 'native state stays 0 without a draw');
  assert.equal(f.model.verdictScp, null, 'no zero-frame win (native frame-less-win-before-frame tiles 0)');
  assert.deepEqual(f.model.scratchRaster.percentages(), [0, 0]);
  f.frame();
  assert.equal(f.model.done, false, 'one draw of a single stroke is far below the win threshold');
  const ref = createRoP6Minigame({ game: 'scratch', key: 0, win: 302, lose: 303 }).state;
  ref.scratchPress(-10, 220); ref.scratchMove(558, 220);
  const pct = f.model.scratchRaster.percentages();
  const rp = ref.scratchRaster.percentages();
  assert.ok(Math.abs(pct[0] - rp[0]) < 0.01 && Math.abs(pct[1] - rp[1]) < 0.01, 'only the latest stroke (y=220) is sampled');
  assert.ok(Math.abs(pct[0] - 19.721206665039062) < 0.01 && Math.abs(pct[1] - 19.721216201782227) < 0.01, 'near the native frame-less-win-after-frame percentages');
});

// A-02: cflInputSingleTouchParser::ProcIncomingTouchEvent (@0x27b75c) tracks the
// first id at +0xc and rejects a different id before mask/coords (native
// secondary-pointer reveals nothing and keeps trackedFinger 11).
test('a second pointer never rubs while the first owns the scratch gesture', () => {
  const f = fixture();
  f.dispatch('pointerdown', 50, 50, { pointerId: 11, pointerType: 'touch', isPrimary: true });
  f.frame();
  f.dispatch('pointerdown', 498, 50, { pointerId: 22, pointerType: 'touch', isPrimary: false });
  f.dispatch('pointermove', 498, 250, { pointerId: 22, pointerType: 'touch', isPrimary: false });
  f.frame();
  assert.deepEqual(f.model.scratchRaster.percentages(), [0, 0], 'native secondary-pointer reveals nothing');
  assert.equal(f.calls.filter((c) => c.name === 'scratchMove').length, 0);
  const tracked = vm.runInContext('rop6MgScratchPointer', f.ctx);
  assert.ok(tracked && tracked.id === 11 && tracked.held === true, 'the tracked finger is still id 11');
});

test('a move without the owning down is rejected (native +0xc)', () => {
  const f = fixture();
  f.dispatch('pointerdown', 50, 50, { pointerId: 11, pointerType: 'touch', isPrimary: true });
  f.frame();
  f.dispatch('pointermove', 498, 250, { pointerId: 22, pointerType: 'touch', isPrimary: false });
  f.frame();
  assert.deepEqual(f.model.scratchRaster.percentages(), [0, 0]);
  assert.equal(f.calls.filter((c) => c.name === 'scratchMove').length, 0);
});

test('a foreign pointercancel never retires the tracked owner', () => {
  const f = fixture();
  const owner = { pointerId: 11, pointerType: 'touch', isPrimary: true };
  f.dispatch('pointerdown', 50, 50, owner);
  f.frame();
  f.dispatch('pointercancel', 498, 250, { pointerId: 22, pointerType: 'touch', isPrimary: false });
  const tracked = vm.runInContext('rop6MgScratchPointer', f.ctx);
  assert.ok(tracked && tracked.id === 11 && tracked.held === true, 'the foreign cancel is ignored');
  // The owner still owns its terminal edge: the release is consumed by the
  // scratch lane and never advances the resumed scene's dialogue.
  let textAdvances = 0;
  Object.assign(f.ctx, { rop6QxFinger: null, rop6TqClaim: null, rop6OverlayTap: () => false,
    rop6BacklogOv: {}, rop6PpMenu: null, rop6PpInven: null, rop6TlTapAt: () => null, rop6PpTalkTapAt: () => 'tap' });
  Object.assign(f.ctx.play, { waits: () => ['text'], advanceText: () => { textAdvances += 1; } });
  f.dispatch('pointerup', 50, 150, owner);
  assert.equal(textAdvances, 0, 'the owner release is consumed by the scratch gesture');
  assert.match(f.canvas.dataset.rop6Fire || '', /^tap:minigame:scratch:/);
});

// A-02 held-win release order: native rejects the foreign lift and keeps id 11,
// so the completing finger's release is consumed by the win and never advances
// the resumed scene's waiting dialogue.
test('a held win keeps the owner: a foreign release is ignored and the owner release never advances the scene', () => {
  const f = fixture();
  const owner = { pointerId: 11, pointerType: 'touch', isPrimary: true };
  f.dispatch('pointerdown', -10, 20, owner);
  for (let y = 20; y <= 280 && !f.model.done; y += 20) {
    f.dispatch('pointermove', 558, y, owner); f.frame();
    f.dispatch('pointermove', -10, y, owner); f.frame();
  }
  assert.equal(f.model.verdictScp, 302, 'the scratch win fires');
  let textAdvances = 0;
  Object.assign(f.ctx, { rop6QxFinger: null, rop6TqClaim: null, rop6OverlayTap: () => false,
    rop6BacklogOv: {}, rop6PpMenu: null, rop6PpInven: null,
    rop6TlTapAt: () => null, rop6PpTalkTapAt: () => 'tap' });
  Object.assign(f.ctx.play, { waits: () => ['text'], advanceText: () => { textAdvances += 1; } });
  f.dispatch('pointerup', 498, 150, { pointerId: 22, pointerType: 'touch', isPrimary: false });
  assert.ok(vm.runInContext('rop6MgScratchPointer', f.ctx), 'a foreign release keeps the held-win owner (native rejects id 22 @0x27b76a)');
  f.dispatch('pointerup', 50, 150, owner);
  assert.equal(textAdvances, 0, 'the completing finger release is consumed by the win, not the resumed scene');
  assert.equal(f.canvas.dataset.rop6Fire, 'tap:minigame:scratch:done');
});
