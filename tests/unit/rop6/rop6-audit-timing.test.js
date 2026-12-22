import assert from 'node:assert/strict';
import test from 'node:test';
import { createRop6TalentQteHost } from '../../../src/packs/rop6/host/talent-qte.js';
import { installPlayUpCore, installTrailFingers } from '../../../src/packs/rop6/host/frame-input.js';

function timingHost(kind = 'timing') {
  const captures = [];
  const phases = [];
  const qte = { claim: null, presses: 0, finger: null, point: null, edges: 0 };
  const play = {
    frame: 42,
    verdictState: () => ({ qte: { kind, verdict: 0, state: { inWindow: true } } }),
    qteTouch: (phase) => { phases.push(phase); return { status: 'accepted' }; },
  };
  const host = createRop6TalentQteHost({
    hostState: { ingame: { qte } }, memBudget: 1048576,
    canvas: { dataset: {}, setPointerCapture: (id) => captures.push(id) },
    canvasPoint: () => ({ x: 200, y: 150 }),
    rop6DpCss: { w: 640, h: 384 },
    ROP6_DESIGN: { w: 1280, h: 768 },
    getMode: () => 'play', getPlay: () => play,
    gate: { isCurrent: () => true }, rop6GuestInputAllowed: () => true,
  });
  return { host, play, qte, captures, phases };
}

test('timing never judges a second finger while the first is resting or claimed', () => {
  const { host, qte, captures, phases, play } = timingHost();
  const first = { pointerId: 4, isPrimary: true };
  const other = { pointerId: 5, isPrimary: false };
  qte.finger = 4;
  qte.point = { x: 12, y: 24 };
  host.rop6TqDown(other);
  assert.deepEqual(qte.point, { x: 12, y: 24 });
  assert.equal(qte.claim, null);
  assert.deepEqual(phases, []);
  host.rop6QxUp(first);
  host.rop6TqDown(first);
  host.rop6TqDown(other);
  host.rop6TqDown(first);
  assert.equal(qte.claim, 4);
  assert.deepEqual(captures, [4]);
  assert.deepEqual(phases, ['release', 'press']);
  const c = {
    canvas: host.canvas, rop6HostState: { ingame: { qte } }, play,
    rop6QtDesign: (p) => p,
  };
  installPlayUpCore(c);
  assert.equal(c.rop6PlayUpQteClaim({ x: 3, y: 4 }, first), true);
  assert.equal(qte.point, null);
  assert.equal(qte.claim, null);
  assert.deepEqual(phases, ['release', 'press', 'release']);
});

test('a second finger cannot press tab or tabRush while the primary pointer is down', () => {
  for (const kind of ['tab', 'tabRush']) {
    const { host, play, qte, phases } = timingHost(kind);
    const c = {
      canvas: host.canvas, mode: 'play', gate: { isCurrent: () => true }, play,
      rop6HostState: { ingame: { qte } }, guestInputAllowed: () => true,
      canvasPoint: () => ({ x: 300, y: 200 }), rop6ToDesign: (p) => p, rop6QtDesign: (p) => p,
      rop6QtLiveKind: () => kind, rop6QtKinds: new Set(['tab', 'tabRush']),
      rop6ScratchCtrl: { isActive: () => false }, rop6MgScratchDown() {},
    };
    play.waits = () => ['qte'];
    installTrailFingers(c);
    const first = { pointerId: 4, isPrimary: true };
    c.rop6PpDown(first);
    host.rop6QxDown(first);
    c.rop6PpDown({ pointerId: 5, isPrimary: false });
    assert.equal(qte.finger, 4);
    assert.deepEqual(phases, ['press']);
  }
});

test('timing QTE captures its pointer exactly once and cancels only the claimed pointer', () => {
  const { host, qte, captures, phases } = timingHost();
  const down = { pointerId: 7, isPrimary: true };
  host.rop6TqDown(down);
  host.rop6QxDown(down);
  assert.deepEqual(captures, [7]);
  assert.deepEqual(phases, ['press']);
  assert.equal(qte.claim, 7);
  host.rop6TqCancel({ pointerId: 9, type: 'lostpointercapture' });
  assert.equal(qte.claim, 7);
  host.rop6TqCancel({ pointerId: 7, type: 'lostpointercapture' });
  assert.equal(qte.claim, null);
  host.rop6TqCancel({ pointerId: 7, type: 'pointercancel' });
  assert.equal(qte.presses, 1);
  assert.deepEqual(phases, ['press', 'release']);
  assert.equal(qte.point, null);
});

test('timing input remains usable if the browser can no longer capture that pointer', () => {
  const { host, qte, phases } = timingHost();
  host.canvas.setPointerCapture = () => { throw new Error('inactive pointer'); };
  host.rop6TqDown({ pointerId: 0 });
  assert.equal(qte.claim, 0);
  assert.deepEqual(phases, ['press']);
});

test('the timing handler leaves slide capture to the gesture handler', () => {
  const { host, qte, captures, phases } = timingHost('slide');
  host.rop6TqDown({ pointerId: 2 });
  assert.deepEqual(captures, []);
  assert.deepEqual(phases, []);
  assert.equal(qte.claim, null);
});
