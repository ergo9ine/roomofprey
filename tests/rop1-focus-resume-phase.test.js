import test from 'node:test';
import assert from 'node:assert/strict';
import { GameSession } from '../src/game/vm.js';
// nativeCursorInput is the host's transient cursor-contact owner and is never serialized in a checkpoint
// (vm.js refreshNativeCursorContact); a restored session legitimately starts without it.
const checkpointSnapshot = session => { const { nativeCursorInput, ...rest } = session.snapshot(); return rest; };

// Original EventMgr_tickMovie @0x37e74 tests Map_isEffOn before calling
// procCamera and returns 1 unconditionally after that call (@0x37e84).
// Hold/cancel may finish visually now, but subsequent bytecode runs next tick.
const FOCUS = { hold: '030164003c00', smooth: '030064003c00', cancel: '04' };
function fixture(kind, { pack = 1, tail = '25ff00' } = {}) {
  const map = { id: 900, imageId: 0, musicId: 0, sprites: [], doors: [], zones: [],
    conditions: { chunks: [{ id: 0, hex: '01' }] },
    functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: FOCUS[kind] + tail }] },
    strings: { entries: [{ id: 0, text: 'next' }] } };
  const context = { mapsJson: { maps: [map] }, spritesJson: { sprites: [] },
    imageDimensions: { 0: { w: 275, h: 206 } } };
  const session = new GameSession(context);
  // A non-Pack1 generic-VM context is a scope control, not a claim about the
  // separate RoP2/3 VMs' opcode geometry or original timing.
  if (pack !== 1) session.gamePack = { ...session.gamePack, id: pack };
  session.loadMap(900);
  return { session, context };
}
function finishVisual(session) {
  let ticks = 0;
  while (session.wait === 'focus') {
    assert.ok(ticks++ < 100, 'Focus must finish');
    session.tick();
  }
  return ticks;
}

test('Pack1 direct focus keeps 2+10 visual ticks, then a separate owner-resume tick', () => {
  const { session: s } = fixture('hold');
  assert.deepEqual([s.wait, s.game.focus.phase, s.game.focus.counter], ['focus', 'direct', 2]);
  s.tick(); assert.deepEqual([s.game.focus.phase, s.game.focus.counter], ['direct', 1]);
  s.tick(); assert.deepEqual([s.game.focus.phase, s.game.focus.counter], ['hold', 10]);
  for (let counter = 9; counter >= 1; counter--) {
    s.tick(); assert.deepEqual([s.wait, s.game.focus.phase, s.game.focus.counter], ['focus', 'hold', counter]);
  }
  s.tick();
  assert.equal(s.wait, 'yield');
  assert.equal(s.dialogue, null);
  assert.equal(s.cameraEffOn, false);
  assert.deepEqual([s.game.focus.phase, s.game.focus.counter], ['spot', 0]);
  assert.equal(s.funcQueue[0].pc, 1, 'Textbox opcode has not run');
  s.tick(); assert.equal(s.wait, 'dialogue'); assert.equal(s.dialogue.rawText, 'next');
});

test('Pack1 smooth focus also separates visible spot completion from bytecode resume', () => {
  const { session: s } = fixture('smooth');
  const movementTicks = Math.max(Math.ceil(Math.abs(s.cameraTarget.x - s.camera.x) / 5),
    Math.ceil(Math.abs(s.cameraTarget.y - s.camera.y) / 5));
  assert.equal(finishVisual(s), movementTicks + 11, 'Movement, arrival, then10hold ticks');
  assert.equal(s.wait, 'yield'); assert.equal(s.game.focus.phase, 'spot'); assert.equal(s.dialogue, null);
  s.tick(); assert.equal(s.wait, 'dialogue');
});

test('Pack1 cancel paints all 5 expansion counters then one clear frame before dialogue', () => {
  const { session: s } = fixture('cancel');
  const counters = [];
  while (s.wait === 'focus') { counters.push(s.game.focus.counter); s.tick(); }
  assert.deepEqual(counters, [5, 4, 3, 2, 1]);
  assert.equal(s.wait, 'yield'); assert.equal(s.game.focus, null); assert.equal(s.cameraEffOn, false);
  assert.equal(s.dialogue, null); assert.equal(s.funcQueue[0].pc, 1);
  s.tick(); assert.equal(s.wait, 'dialogue');
});

for (const kind of ['hold', 'cancel']) {
  test(`Pack1 ${kind} completion repaint/snapshot cannot consume the owner wait`, () => {
    const { session: s } = fixture(kind); finishVisual(s);
    const before = s.serialize();
    for (let i = 0; i < 3; i++) {
      const copy = s.snapshot(); if (copy.focus) copy.focus.phase = 'corrupted-copy';
      s.didRender();
    }
    assert.deepEqual(s.serialize(), before); assert.equal(s.wait, 'yield');
    assert.equal(s.dialogue, null);
    s.tick(); assert.equal(s.wait, 'dialogue');
  });

  test(`Pack1 ${kind} completed frame serializes and restores an independent one-tick continuation`, () => {
    const { session: s, context } = fixture(kind); finishVisual(s);
    const saved = JSON.parse(JSON.stringify(s.serialize()));
    const copy = GameSession.deserialize(saved, context);
    assert.deepEqual(JSON.parse(JSON.stringify(copy.serialize())), saved); assert.equal(copy.wait, 'yield');
    assert.equal(copy.snapshot().focus?.phase ?? null, kind === 'hold' ? 'spot' : null);
    copy.tick(); assert.equal(copy.wait, 'dialogue');
    assert.equal(s.wait, 'yield', 'Restored copy does not advance original');
    assert.equal(saved.wait, 'yield', 'Restoring does not alter serialized input');
    s.tick(); assert.deepEqual(checkpointSnapshot(copy), checkpointSnapshot(s));
  });

  test(`Pack1 skip from ${kind} completed frame resumes without replaying focus effects`, () => {
    const { session: s } = fixture(kind); finishVisual(s); s.drainEffects();
    const cursor = { ...s.game.cursor };
    s.setSkipEvent(true); s.tick();
    assert.equal(s.wait, null); assert.equal(s.dialogue, null);
    assert.equal(s.skipping, false, 'Event end clears skip');
    assert.deepEqual(s.game.cursor, cursor);
    assert.ok(!s.drainEffects().some(e => ['focusSpot', 'focusCancel', 'focusHold'].includes(e.type)));
  });

  test(`Pack1 skip during active ${kind} does not add the ordinary completion wait`, () => {
    const { session: s } = fixture(kind); s.setSkipEvent(true); s.tick();
    assert.equal(s.wait, null); assert.equal(s.skipping, false);
    assert.equal(s.game.focus?.phase ?? null, kind === 'hold' ? 'spot' : null);
  });

  test(`Pack1 ${kind} at function EOF retains event ownership until the next tick`, () => {
    const { session: s } = fixture(kind, { tail: '' }); finishVisual(s);
    assert.equal(s.wait, 'yield'); assert.equal(s.snapshot().status, 'waiting');
    s.tick(); assert.equal(s.wait, null); assert.equal(s.snapshot().status, 'done');
  });

  for (const pack of [2, 3, 4]) test(`Pack${pack} generic focus ${kind} retains its previous immediate continuation`, () => {
    const { session: s } = fixture(kind, { pack });
    assert.equal(finishVisual(s), kind === 'hold' ? 12 : 5);
    assert.equal(s.wait, 'dialogue');
  });
}

// F04: native Map_setFocusCancel @0x4e64c skip arm (0x4e674-0x4e680) clears
// only camera+0x4d and returns without Cursor_moveCenter @0x30cfc. A skipped
// opcode-4 cancel must clear focus and leave the cursor where it is;
// centering stays only on the focus-start/arrival paths.
function dialogueThenFixture(hex, { pack = 1 } = {}) {
  const map = { id: 900, imageId: 0, musicId: 0, sprites: [], doors: [], zones: [],
    conditions: { chunks: [{ id: 0, hex: '01' }] },
    functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: '2201' + hex }] },
    strings: { entries: [{ id: 1, text: 'a' }] } };
  const context = { mapsJson: { maps: [map] }, spritesJson: { sprites: [] },
    imageDimensions: { 0: { w: 275, h: 206 } } };
  const session = new GameSession(context);
  if (pack !== 1) session.gamePack = { ...session.gamePack, id: pack };
  session.loadMap(900);
  return session;
}

// (10,10) sits outside the camera-relative deadzone (x 57..217 at camera
// x=17 on the 275x206 fixture map), so any moveCenter() call observably
// moves it to (137,103). Approved ROP1-B15 (S05-02): pack 1 omits DPY 52.
const OUTSIDE_DEADZONE = { x: 10, y: 10 };

test('Pack1 skipped opcode 4 clears focus without recentering the cursor (execute path)', () => {
  const s = dialogueThenFixture('04');
  assert.equal(s.wait, 'dialogue');
  s.game.cursor = { ...OUTSIDE_DEADZONE };
  s.setSkipEvent(true);
  s.tick();
  assert.equal(s.game.focus, null);
  assert.deepEqual(s.game.cursor, OUTSIDE_DEADZONE);
});

test('Pack1 skip during an active cancel clears focus without recentering the cursor (drain path)', () => {
  const { session: s } = fixture('cancel', { tail: '' });
  assert.equal(s.wait, 'focus');
  s.game.cursor = { ...OUTSIDE_DEADZONE };
  s.setSkipEvent(true);
  s.tick();
  assert.equal(s.game.focus, null);
  assert.deepEqual(s.game.cursor, OUTSIDE_DEADZONE);
});

test('Pack1 skipped focus start still recenters an off-view cursor (arrival path)', () => {
  const s = dialogueThenFixture('030164003c00');
  assert.equal(s.wait, 'dialogue');
  // Outside both the pre-tick deadzone (x 57..217) and the post-move one
  // (x 0..200 at camera x=0), so the arrival recenter must fire.
  s.game.cursor = { x: 220, y: 10 };
  s.setSkipEvent(true);
  s.tick();
  assert.equal(s.game.focus?.phase, 'spot');
  // Approved ROP1-B15 (S05-02): camera 0 + show/2, without DPY 52.
  assert.deepEqual(s.game.cursor, { x: 120, y: 103 });
});

for (const pack of [2, 3, 4]) test(`Pack${pack} skipped cancel keeps its previous recenter (non-Pack1 unchanged)`, () => {
  const { session: s } = fixture('cancel', { pack, tail: '' });
  assert.equal(s.wait, 'focus');
  s.game.cursor = { ...OUTSIDE_DEADZONE };
  s.setSkipEvent(true);
  s.tick();
  assert.equal(s.game.focus, null);
  assert.notDeepEqual(s.game.cursor, OUTSIDE_DEADZONE);
});
