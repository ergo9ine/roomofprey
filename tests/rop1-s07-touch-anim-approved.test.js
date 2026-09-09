/** Approved ROP1-B243 (S07-02): pack-1 touch row selection restarts the label animation.
 *
 * Native MenuFrame_KeyPressed 0x51fdc resets the shared label counter
 * _mainSprite+0xc to 0 after key_UpDown 0x515f0 (0x52014..0x5202c), and
 * NewGame_KeyPressed 0x5a29c does the same (0x5a2d4..0x5a2ec). A touch goes
 * through Menu_ProcessTouchMenuList 0x51c64 (0x51cf8..0x51d04, called from
 * MenuFrame_checkTouchPoint 0x51eb0 and NewGame_checkTouchPoint 0x59e70),
 * which stores the new row but leaves the counter alone, so the newly selected
 * row starts mid-cycle. The owner-approved correction makes a pack-1 touch
 * that moves the selection restart the counter exactly like the key path;
 * packs 2-6 keep the APK behaviour.
 *
 * The tests drive the production touch()/commitPaint() path of
 * src/ui/native-title-menu.js (pack 1 builds its owners with the deferred
 * main/new touch options, so the pending point is consumed by commitPaint).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { animDrawFrame, createNativeTitleMenu } from '../src/ui/native-title-menu.js';
import {
  BACKDROP_DIM_ALPHA, backdropAlphaForCounter, mainMenuPlan, newGamePlan,
} from '../src/render/native-title-menu.js';
import { loadSprites } from '../src/resources/sprites.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const rcm = loadSprites(JSON.parse(fs.readFileSync(
  path.join(here, '..', 'public', 'assets', 'sprites.json'), 'utf8'))).get('s/RCM');

function menu(options = {}) {
  return createNativeTitleMenu({
    hasCheckpoint: false, endings: [], createdAt: 0, now: () => 60_000, ...options,
  });
}

function toMain(controller) {
  const result = controller.pressKey('ok');
  assert.equal(result.next.view, 'main');
}

function toNew(controller) {
  toMain(controller);
  assert.equal(controller.pressKey('ok').next.view, 'new');
}

function advance(controller, count) {
  const trace = [];
  for (let i = 0; i < count; i++) {
    controller.commitPaint(controller.state);
    trace.push([controller.state.anim, animDrawFrame(controller.state.anim),
      backdropAlphaForCounter(controller.state.anim)]);
  }
  return trace;
}

function assertDimTicks(trace) {
  trace.forEach(([counter, drawn, alpha], index) => {
    assert.equal(counter, index + 1 <= 13 ? index + 1 : 1, `counter after paint ${index + 1}`);
    assert.equal(drawn, counter > 12 ? 0 : counter, `drawn frame at counter ${counter}`);
    assert.equal(alpha, counter === 11 || counter === 13 ? BACKDROP_DIM_ALPHA : 1,
      `backdrop alpha at counter ${counter}`);
  });
  assert.deepEqual(trace.map(([counter], index) => (trace[index][2] === BACKDROP_DIM_ALPHA ? index : -1))
    .filter((index) => index >= 0), [10, 12], 'dim paints at counters 11 and 13');
}

test('ROP1-B243 (S07-02): pack-1 main touch row change restarts the label counter like a key', () => {
  const keyed = menu({ packId: 1, deferMainMenuTouch: true });
  toMain(keyed);
  advance(keyed, 8);
  const keyMove = keyed.pressKey('down');
  assert.equal(keyMove.next.mainSelected, 1);
  assert.equal(keyMove.next.anim, 0, 'key handler zeroes the shared counter');
  const keyTrace = advance(keyed, 14);

  const touched = menu({ packId: 1, deferMainMenuTouch: true });
  toMain(touched);
  advance(touched, 8);
  touched.touch(120, 136 + 18);
  touched.commitPaint(touched.state);
  assert.equal(touched.state.mainSelected, 1);
  const touchTrace = [[touched.state.anim, animDrawFrame(touched.state.anim),
    backdropAlphaForCounter(touched.state.anim)], ...advance(touched, 13)];
  assert.deepEqual(touchTrace, keyTrace,
    'the same committed-counter trace (post-paint counters) as the key move');
  assertDimTicks(keyTrace);

  const immediate = menu({ packId: 1 });
  toMain(immediate);
  advance(immediate, 8);
  const tap = immediate.touch(120, 136 + 18);
  assert.equal(tap.next.mainSelected, 1);
  assert.equal(tap.next.anim, 0, 'the touch handler itself restarts the counter');
});

test('ROP1-B243 (S07-02): pack-1 new-game touch row change restarts the label counter like a key', () => {
  const keyed = menu({ packId: 1, deferNewMenuTouch: true });
  toNew(keyed);
  advance(keyed, 8);
  keyed.pressKey('down');
  const keyMove = keyed.pressKey('down');
  assert.equal(keyMove.next.newSelected, 2);
  assert.equal(keyMove.next.anim, 0);
  const keyTrace = advance(keyed, 14);

  const touched = menu({ packId: 1, deferNewMenuTouch: true });
  toNew(touched);
  advance(touched, 8);
  touched.touch(120, 210 + 15);
  touched.commitPaint(touched.state);
  assert.equal(touched.state.newSelected, 2);
  const touchTrace = [[touched.state.anim, animDrawFrame(touched.state.anim),
    backdropAlphaForCounter(touched.state.anim)], ...advance(touched, 13)];
  assert.deepEqual(touchTrace, keyTrace);
  assertDimTicks(keyTrace);

  const immediate = menu({ packId: 1 });
  toNew(immediate);
  advance(immediate, 8);
  const tap = immediate.touch(120, 210 + 15);
  assert.equal(tap.next.newSelected, 2);
  assert.equal(tap.next.anim, 0, 'the touch handler itself restarts the counter');
});

test('ROP1-B243 (S07-02): selected-row, outside-row, key and packs 2-6 paths stay as before', () => {
  // A touch on the already selected row still confirms it and never touches the counter.
  const confirm = menu({ packId: 1 });
  toMain(confirm);
  advance(confirm, 8);
  const ok = confirm.touch(120, 99 + 15);
  assert.equal(ok.next.view, 'new', 'selected main row confirms');
  assert.equal(ok.next.anim, 8, 'confirming does not restart the counter');

  // A touch outside every row changes nothing.
  const outside = menu({ packId: 1 });
  toMain(outside);
  advance(outside, 8);
  const miss = outside.touch(120, 50);
  assert.equal(miss.next.mainSelected, 0);
  assert.equal(miss.next.anim, 8);
  assert.equal(miss.changed, false);

  // The key path already restarted the counter at the base; it must stay.
  const keyed = menu({ packId: 1 });
  toMain(keyed);
  advance(keyed, 8);
  assert.equal(keyed.pressKey('up').next.anim, 0);

  // Packs 2-6 keep the APK rule: a touch row change leaves the counter alone.
  for (const packId of [2, 3, 4, 5, 6]) {
    const pack = menu({ packId });
    toMain(pack);
    advance(pack, 8);
    const tap = pack.touch(120, 136 + 18);
    assert.equal(tap.next.mainSelected, 1);
    assert.equal(tap.next.anim, 8, `pack ${packId} keeps the APK mid-cycle start`);
    const fresh = menu({ packId });
    toNew(fresh);
    advance(fresh, 8);
    const tapNew = fresh.touch(120, 210 + 15);
    assert.equal(tapNew.next.newSelected, 2);
    assert.equal(tapNew.next.anim, 8, `pack ${packId} new list keeps the APK mid-cycle start`);
  }
});

// Paint through the production deferred path: the host builds the plan from
// paintState (src/app.js paintTitleMenuOverlay) and then commits it. Returns
// [drawn selected frame, backdrop alpha] per painted plan.
function planTrace(controller, planFn, paints, firstFromPaintState) {
  const trace = [];
  for (let i = 0; i < paints; i += 1) {
    const state = (i === 0 && firstFromPaintState) ? controller.paintState : controller.state;
    const plan = planFn(state, { rcm });
    const selected = plan.ops.find((op) => op.op === 'sprite' && op.direction === 1);
    trace.push([selected.frame, plan.ops[1].alpha]);
    controller.commitPaint(plan);
  }
  return trace;
}

test('ROP1-B243 (S07-02): the touch-consuming paint draws the new row at frame 0, like the key path', () => {
  // Native MenuFrame_Render 0x5208c / NewGame_Render 0x5a3f0 consume the pending
  // touch BEFORE drawing anything (0x520a8/0x5a40c MainFrame_isTouchState ->
  // 0x52198/0x5a510 MenuFrame/NewGame_checkTouchPoint -> 0x520c0/0x5a424
  // MenuFrame_drawBack, then the selected label SS_DrawSprite 0x52168/0x5a4dc
  // drawing frame [counter] and storing drawn+1 at 0x52170..0x52178 /
  // 0x5a4e4..0x5a4ec). With the approved reset the consuming render therefore
  // draws the new row at frame 0 over the alpha-255 backdrop, exactly like the
  // first render after an up/down key. Start counters 10/12 (glitch frames)
  // and 11/13 (dim backdrop, MenuFrame_drawBack 0x5206c..0x5207c) cover the
  // phases the old paintState projection leaked into the first touch paint.
  for (const start of [8, 10, 11, 12, 13]) {
    const keyed = menu({ packId: 1, deferMainMenuTouch: true });
    toMain(keyed);
    planTrace(keyed, mainMenuPlan, start, false);
    keyed.pressKey('down');
    const keyTrace = planTrace(keyed, mainMenuPlan, 14, false);

    const touched = menu({ packId: 1, deferMainMenuTouch: true });
    toMain(touched);
    planTrace(touched, mainMenuPlan, start, false);
    touched.touch(120, 136 + 18);
    const touchTrace = planTrace(touched, mainMenuPlan, 14, true);

    assert.deepEqual(touchTrace[0], [0, 1],
      `main start ${start}: the consuming paint draws the new row at frame 0 over alpha 255`);
    assert.deepEqual(touchTrace, keyTrace,
      `main start ${start}: the whole touch frame/alpha sequence equals the key path`);
    assert.deepEqual(
      keyTrace.map(([, alpha], index) => (alpha === BACKDROP_DIM_ALPHA ? index : -1))
        .filter((index) => index >= 0),
      [11, 13], `main start ${start}: dim paints at drawn counters 11 and 13`);

    const newKeyed = menu({ packId: 1, deferNewMenuTouch: true });
    toNew(newKeyed);
    planTrace(newKeyed, newGamePlan, start, false);
    newKeyed.pressKey('down');
    newKeyed.pressKey('down');
    const newKeyTrace = planTrace(newKeyed, newGamePlan, 14, false);

    const newTouched = menu({ packId: 1, deferNewMenuTouch: true });
    toNew(newTouched);
    planTrace(newTouched, newGamePlan, start, false);
    newTouched.touch(120, 210 + 15);
    const newTouchTrace = planTrace(newTouched, newGamePlan, 14, true);

    assert.deepEqual(newTouchTrace[0], [0, 1],
      `new start ${start}: the consuming paint draws the new row at frame 0 over alpha 255`);
    assert.deepEqual(newTouchTrace, newKeyTrace,
      `new start ${start}: the whole touch frame/alpha sequence equals the key path`);
    assert.deepEqual(
      newKeyTrace.map(([, alpha], index) => (alpha === BACKDROP_DIM_ALPHA ? index : -1))
        .filter((index) => index >= 0),
      [11, 13], `new start ${start}: dim paints at drawn counters 11 and 13`);
  }
});

test('ROP1-B243 (S07-02): deferred packs 2-6 still paint the pending touch at the old counter', () => {
  // The paintState anim-0 projection is pack 1 only; packs 2-6 keep the APK
  // mid-cycle first paint on the deferred path too.
  for (const packId of [2, 3, 4, 5, 6]) {
    const touched = menu({ packId, deferMainMenuTouch: true });
    toMain(touched);
    planTrace(touched, mainMenuPlan, 11, false);
    touched.touch(120, 136 + 18);
    assert.equal(touched.paintState.anim, 11, `pack ${packId} projects the old counter`);
    const first = planTrace(touched, mainMenuPlan, 1, true);
    assert.deepEqual(first, [[11, BACKDROP_DIM_ALPHA]],
      `pack ${packId} paints the new row at the old dim phase`);
  }
});
