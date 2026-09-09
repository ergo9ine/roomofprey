import test from 'node:test';
import assert from 'node:assert/strict';
import { GameSession } from '../src/game/vm.js';
import { MAX_AUTO_STEPS } from '../src/game/opening.js';
// nativeCursorInput is the host's transient cursor-contact owner and is never serialized in a checkpoint
// (vm.js refreshNativeCursorContact); a restored session legitimately starts without it.
const checkpointSnapshot = session => { const { nativeCursorInput, ...rest } = session.snapshot(); return rest; };

// Original EventMgr_movieSkip stops after a dispatch wrapper clears skip.
// A newly installed 44/47 fade must retain its setter state until the next
// tickMovie. Fresh map50 native trace directly proves 47 (alpha254/dx-12,
// zero tickAlpha calls at t0; 242/-18 at t1). The 44 and choice cases below
// are bounded sibling-wrapper/owner regressions, not extra native captures.
// Approved ROP1-B162 (S04-02): # landing on an ALREADY running fade finishes
// it in that tick. A newly installed 44/47 still waits for the next tick.
// No observed native state is injected.
function fixture(hex, pack = 1) {
  const map = { id: 900, imageId: 0, musicId: 0, sprites: [], doors: [], zones: [],
    conditions: { chunks: [{ id: 0, hex: '01' }] },
    functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex }] },
    strings: { entries: [1, 2, 3].map(id => ({ id, text: `text${id}` })) } };
  const context = { mapsJson: { maps: [map] }, spritesJson: { sprites: [] },
    imageDimensions: { 0: { w: 275, h: 206 } } };
  const session = new GameSession(context);
  // Shared-base scope control only; not native evidence for another APK.
  if (pack !== 1) session.gamePack = { ...session.gamePack, id: pack };
  session.loadMap(900); session.drainEffects();
  const calls = { normal: 0, fade: 0, fade44: 0 };
  for (const [method, key] of [['tickNormal', 'normal'], ['progressFade', 'fade'], ['progressScreenAlpha', 'fade44']]) {
    const actual = session[method];
    session[method] = function (...args) { calls[key]++; return actual.apply(this, args); };
  }
  return { session, context, calls };
}

function withoutReentryHold() {
  const body = GameSession.prototype.tickSkipping.toString();
  const guard = 'if (this.gamePack.id === 1 && guard > 1) return this.snapshot();';
  assert.equal(body.split(guard).length, 2, 'Changed product seam requires reviewing this negative control');
  // Instance-only source mutation. All other production branches and the
  // actual budget constant survive; no prototype/global state is changed.
  return new Function('MAX_AUTO_STEPS', `return ({ ${body.replace(guard, '')} }).tickSkipping;`)(MAX_AUTO_STEPS);
}

for (const [owner, prefix] of [['dialogue', '2201'], ['delay', '0e05']]) {
  test(`Pack1 skip drains ${owner} into op47 setter254, without a same-tick normal service`, () => {
    const { session: s, calls } = fixture(prefix + '2f0105');
    assert.equal(s.wait, owner); s.setSkipEvent(true); s.tick();
    assert.equal(s.wait, 'fade'); assert.equal(s.skipping, false);
    assert.equal(s.alpha, 254, 'new fade setter must not prematurely become242');
    assert.equal(s.fade.step, -12); assert.deepEqual(calls, { normal: 0, fade: 0, fade44: 0 });
    s.tick(); assert.equal(s.alpha, 242); assert.equal(s.fade.step, -18);
    assert.deepEqual(calls, { normal: 1, fade: 1, fade44: 0 });
  });
}

for (const [name, setup, opcode, start, first, dx] of [
  ['to scene', '2e01', '2c0132373c00', 1, 6, 5],
  // Approved ROP1-B251 (S09-01): direction 0 starts the disabled -1 at the
  // 254 endpoint, so the retained setter state is 254 and the first
  // tickAlpha step is 249 (not the old one-tick -1 -> floor snap).
  ['disabled to color', '', '2c0032373c00', 254, 249, -5],
]) {
  test(`Pack1 skip stop at op44 ${name} retains setter state until next tick`, () => {
    const { session: s, calls } = fixture('2201' + setup + opcode);
    s.setSkipEvent(true); s.tick();
    assert.equal(s.wait, 'fade44'); assert.equal(s.skipping, false);
    assert.equal(s.alpha, start); assert.equal(s.game.screenAlpha.dx, dx);
    assert.deepEqual(calls, { normal: 0, fade: 0, fade44: 0 });
    s.tick(); assert.equal(s.alpha, first); assert.equal(calls.fade44, 1);
  });
}

for (const [name, code, wait, start, end, kind] of [
  ['47 to color', '2f0105', 'fade', 254, 0, 'fade'],
  ['47 to scene', '2f0005', 'fade', 1, 255, 'fade'],
  ['44 to scene', '2e012c0132373c00', 'fade44', 1, 255, 'fade44'],
]) {
  test(`Approved ROP1-B162: # on already running ${name} finishes at the end alpha in one tick`, () => {
    const { session: s, calls } = fixture(code);
    assert.equal(s.wait, wait); assert.equal(s.alpha, start);
    s.setSkipEvent(true); s.tick();
    assert.equal(s.wait, null);
    assert.equal(s.alpha, end);
    assert.equal(s.skipping, false);
    assert.equal(calls.normal, 0);
    assert.ok(calls[kind] > 1, 'the running fade is fast-finished, not stepped once');
    const serviced = calls[kind];
    s.tick();
    assert.equal(calls[kind], serviced, 'a finished fade is not stepped again on the next tick');
  });
}

test('negative control: ordinary non-skip continuation also creates a fade without servicing it', () => {
  const { session: s, calls } = fixture('0e012f0105');
  s.tick(); assert.equal(s.wait, 'fade'); assert.equal(s.alpha, 254);
  assert.deepEqual(calls, { normal: 1, fade: 0, fade44: 0 });
  s.tick(); assert.equal(s.alpha, 242); assert.equal(calls.fade, 1);
});

test('direct non-skipping tickSkipping helper call retains its prior normal single-step contract', () => {
  const { session: s, calls } = fixture('2f0105');
  assert.equal(s.skipping, false); s.tickSkipping();
  assert.equal(s.alpha, 242); assert.deepEqual(calls, { normal: 1, fade: 1, fade44: 0 });
});

test('skip drain entering op51 stops at the real choice, without normal-owner reentry or an answer', () => {
  const { session: s, calls } = fixture('22013301020304050e05');
  s.setSkipEvent(true); s.tick();
  assert.equal(s.wait, 'select'); assert.equal(s.skipping, false);
  assert.equal(s.select.confirmed, false); assert.equal(s.select.confirmedIndex, null);
  assert.equal(s.select.options.length, 2); assert.equal(s.delayTicks, 0);
  assert.equal(calls.normal, 0, 'the choice setter ends this movieSkip invocation');
  const saved = s.serialize(); s.didRender(); assert.deepEqual(s.serialize(), saved);
  s.tick(); assert.equal(s.wait, 'select'); assert.equal(s.select.confirmed, false);
});

test('negative control: # on an existing select leaves it unconfirmed and never pumps past it', () => {
  const { session: s, calls } = fixture('3301020304050e05');
  const selectId = s.select.id; s.setSkipEvent(true); s.tick();
  assert.equal(s.wait, 'select'); assert.equal(s.select.id, selectId);
  assert.equal(s.select.confirmed, false); assert.equal(s.skipping, true);
  assert.deepEqual(calls, { normal: 0, fade: 0, fade44: 0 });
});

test('skip stop continuation survives serialize/deserialize without consuming its new fade', () => {
  const { session: s, context } = fixture('22012f0105');
  s.setSkipEvent(true); s.tick(); assert.equal(s.alpha, 254);
  const saved = JSON.parse(JSON.stringify(s.serialize()));
  const restored = GameSession.deserialize(saved, context);
  s.didRender(); assert.deepEqual(JSON.parse(JSON.stringify(s.serialize())), saved);
  restored.tick(); assert.equal(restored.alpha, 242); assert.equal(s.alpha, 254);
  s.tick(); assert.deepEqual(checkpointSnapshot(restored), checkpointSnapshot(s));
});

for (const pack of [2, 3, 4]) {
  test(`shared-base Pack${pack} retains its preexisting skip-stop normal reentry`, () => {
    const { session: s, calls } = fixture('22012f0105', pack);
    s.setSkipEvent(true); s.tick();
    assert.equal(s.wait, 'fade'); assert.equal(s.alpha, 242); assert.equal(s.skipping, false);
    assert.deepEqual(calls, { normal: 1, fade: 1, fade44: 0 });
  });
}

for (const [name, suffix, expectedAlpha, oldAlpha, stepOwner] of [
  ['47', '2f0105', 254, 242, 'fade'],
  ['44', '2e012c0132373c00', 1, 6, 'fade44'],
]) {
  test(`removing only the reentry hold reproduces and detects the premature ${name} alpha step`, () => {
    const { session: s, calls } = fixture('2201' + suffix);
    s.tickSkipping = withoutReentryHold();
    s.setSkipEvent(true); s.tick();
    assert.equal(s.alpha, oldAlpha); assert.equal(calls.normal, 1); assert.equal(calls[stepOwner], 1);
    assert.throws(() => assert.equal(s.alpha, expectedAlpha), { code: 'ERR_ASSERTION' });
  });
}

test('removing the hold is observable at choice entry even though tickNormal cannot answer the choice', () => {
  const { session: s, calls } = fixture('2201330102030405');
  s.tickSkipping = withoutReentryHold(); s.setSkipEvent(true); s.tick();
  assert.equal(s.wait, 'select'); assert.equal(s.select.confirmed, false);
  assert.equal(calls.normal, 1);
  assert.throws(() => assert.equal(calls.normal, 0), { code: 'ERR_ASSERTION' });
});
