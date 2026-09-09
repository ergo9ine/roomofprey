import test from 'node:test';
import assert from 'node:assert/strict';
import { GameSession } from '../src/game/vm.js';
import { overlayForSnapshot } from '../src/render/scene.js';
// nativeCursorInput is the host's transient cursor-contact owner and is never serialized in a checkpoint
// (vm.js refreshNativeCursorContact); a restored session legitimately starts without it.
const checkpointSnapshot = session => { const { nativeCursorInput, ...rest } = session.snapshot(); return rest; };

const byte = value => (value & 255).toString(16).padStart(2, '0');
const word = value => byte(value) + byte(value >> 8);
function fixture(hex, pack = 1) {
  const map = { id: 900, imageId: 0, musicId: 0, sprites: [], doors: [], zones: [],
    conditions: { chunks: [{ id: 0, hex: '01' }] },
    functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex }] }, strings: { entries: [] } };
  const context = { mapsJson: { maps: [map] }, spritesJson: { sprites: [] }, imageDimensions: { 0: { w: 275, h: 206 } } };
  const session = new GameSession(context);
  if (pack !== 1) session.gamePack = { ...session.gamePack, id: pack };
  session.loadMap(900);
  return { session, context };
}
function glide(from, to, tail = '0e02', pack = 1) {
  const f = fixture('06' + from.map(word).join('') + '07' + to.map(word).join('') + tail, pack);
  f.session.tick(); // op6 retains its ordinary single owner wait.
  assert.equal(f.session.wait, 'cursor');
  return f;
}

for (const [name, from, to] of [
  ['right', [80, 100], [93, 100]], ['left', [93, 100], [80, 100]],
  ['down', [80, 100], [80, 112]], ['up', [80, 112], [80, 100]],
  ['both axes', [80, 100], [93, 112]], ['already there', [80, 100], [80, 100]],
]) test(`Pack1 cursor ${name}: arrival, clear, and script resume are distinct owner ticks`, () => {
  const { session: s } = glide(from, to);
  const ticks = Math.max(...from.map((value, i) => Math.ceil(Math.abs(to[i] - value) / 5)));
  for (let i = 1; i <= ticks; i++) {
    s.tick();
    assert.deepEqual([s.game.cursor.x, s.game.cursor.y], from.map((value, axis) =>
      value + Math.sign(to[axis] - value) * Math.min(i * 5, Math.abs(to[axis] - value))));
    assert.equal(s.wait, 'cursor'); assert.ok(s.cursorGlide);
  }
  const arrived = s.snapshot();
  s.tick(); assert.equal(s.cursorGlide, null); assert.equal(s.wait, 'yield');
  assert.deepEqual(s.snapshot().cursor, arrived.cursor); assert.equal(s.delayTicks, 0);
  s.tick(); assert.equal(s.wait, 'delay'); assert.equal(s.delayTicks, 2, 'New wait does not progress on the resume tick');
});

for (const phase of ['arrived', 'cleared']) {
  test(`Pack1 cursor ${phase} continuation survives serialization and independent restoration`, () => {
    const { session: s, context } = glide([80, 100], [83, 100]); s.tick();
    if (phase === 'cleared') s.tick();
    const saved = JSON.parse(JSON.stringify(s.serialize()));
    const copy = GameSession.deserialize(saved, context);
    assert.deepEqual(JSON.parse(JSON.stringify(copy.serialize())), saved);
    s.didRender(); s.didRender(); assert.deepEqual(JSON.parse(JSON.stringify(s.serialize())), saved);
    copy.tick(); assert.deepEqual(JSON.parse(JSON.stringify(s.serialize())), saved);
    s.tick(); assert.deepEqual(checkpointSnapshot(copy), checkpointSnapshot(s));
  });
  test(`Pack1 skip during ${phase} cursor completion does not replay motion`, () => {
    const { session: s } = glide([80, 100], [83, 100], ''); s.tick(); if (phase === 'cleared') s.tick();
    const cursor = { ...s.game.cursor }; s.setSkipEvent(true); s.tick();
    assert.equal(s.wait, null); assert.equal(s.snapshot().status, 'done');
    assert.deepEqual(s.game.cursor, cursor); assert.equal(s.cursorGlide, null);
  });
}

test('Pack1 cursor at function EOF stays event-owned through the clear frame', () => {
  const { session: s } = glide([80, 100], [83, 100], ''); s.tick(); s.tick();
  assert.equal(s.wait, 'yield'); assert.equal(s.snapshot().status, 'waiting');
  s.tick(); assert.equal(s.snapshot().status, 'done');
});

for (const pack of [2, 3, 4]) test(`Pack${pack} generic cursor retains previous immediate continuation`, () => {
  const { session: s } = glide([80, 100], [83, 100], '0e02', pack); s.tick();
  assert.equal(s.wait, 'delay'); assert.equal(s.delayTicks, 2);
});

for (const [direction, floor] of [[0, 0], [0, 155], [0, 255], [1, 0]]) {
  test(`Pack1 op44 direction${direction}/floor${floor} ${direction || floor === 255 ? 'keeps disabled alpha -1' : 'fades from 254'} until the first native step`, () => {
    const { session: s } = fixture('2c' + byte(direction) + '32323d' + byte(floor) + '0e02');
    // Approved ROP1-B251 (S09-01): direction 0 maps the disabled -1 to 254
    // like the 255 endpoint before EventMgr_tickAlpha 0x352dc.
    // S04-01: at floor 255 B251's -1 -> 254 start does not apply; the APK
    // keeps -1 (EventMgr_drawAlpha 0x35860 bhi, no fill).
    const startAlpha = direction || floor === 255 ? -1 : 254;
    assert.equal(s.wait, 'fade44'); assert.equal(s.alpha, startAlpha); assert.equal(s.game.screenAlpha.alpha, startAlpha);
    if (direction || floor === 255) assert.equal(overlayForSnapshot(s.snapshot(), { nativeRgb565: true }), null);
    else assert.notEqual(overlayForSnapshot(s.snapshot(), { nativeRgb565: true }), null);
    assert.deepEqual(s.screenColor, { r: 50, g: 50, b: 61 });
    s.tick();
    assert.equal(s.alpha, direction ? 4 : (floor === 255 ? 255 : 249));
    assert.equal(s.wait, 'fade44');
    let remaining = 40; while (s.wait === 'fade44' && remaining-- > 0) s.tick();
    assert.ok(remaining > 0); assert.equal(s.wait, 'delay'); assert.equal(s.delayTicks, 2);
    assert.equal(s.alpha, direction ? 255 : floor);
  });
}

test('Pack1 op44 direction0 fade from the disabled -1 keeps -1 at floor 255 and survives a save', () => {
  // S04-01: at floor 255 the disabled -1 is kept (no 1/255 tint frame); the
  // first tick settles it to 255 via tickNativeAlpha(-1, -5, 255).
  const { session: s, context } = fixture('2c0032323dff0e02');
  const copy = GameSession.deserialize(JSON.parse(JSON.stringify(s.serialize())), context);
  assert.equal(copy.alpha, -1); assert.equal(copy.game.screenAlpha.alpha, -1);
  copy.tick(); assert.equal(copy.alpha, 255); assert.equal(s.alpha, -1);
  s.tick(); assert.deepEqual(checkpointSnapshot(copy), checkpointSnapshot(s));
});

for (const pack of [2, 3, 4]) test(`Pack${pack} generic op44 retains previous disabled-alpha normalization`, () => {
  const { session: s } = fixture('2c0032323dff0e02', pack); assert.equal(s.alpha, 254);
});

test('Pack1 op44 still nudges only the exact enabled endpoint', () => {
  const { session: a } = fixture('2e012c0132323d00'); assert.equal(a.alpha, 1);
  const { session: b } = fixture('2f00052c0032323d00');
  let left = 40; while (b.wait === 'fade' && left-- > 0) b.tick();
  assert.equal(b.wait, 'fade44'); assert.equal(b.alpha, 254);
});
