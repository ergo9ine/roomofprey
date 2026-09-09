// Synthetic phase regressions; the separate APK/app trace supplies pixel evidence.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { MiniGameSession } from '../src/minigames/session.js';
import { createMiniGameController } from '../src/minigames/controller.js';
import { loadSprites } from '../src/resources/sprites.js';
import { NativeCursorInput } from '../src/game/player-actions.js';
import { buildSteamDrawList, createSteamVisual, steamVisualAdvanceAfterPaint, STEAM_ALPHA, getCursorDryMotCount, setCursorDryMotCount } from '../src/minigames/steam.js';
import { hostFunctions } from './helpers/s07-host.js';

const view = readFileSync(new URL('../src/minigames/view.js', import.meta.url), 'utf8');
const start = view.indexOf('  function paintSteam(');
const end = view.indexOf('\n  // ---- ID2 puzzle stage ----', start);
assert.ok(start >= 0 && end > start);
const paintSource = view.slice(start, end);
const sprites = loadSprites(JSON.parse(readFileSync(new URL('../public/assets/sprites.json', import.meta.url))));
const key = n => ({ key: String(n), code: `Digit${n}`, repeat: false });

function fixture({ native = true, popup = false, residue = 0, inheritCounter = false } = {}) {
  if (!inheritCounter) setCursorDryMotCount(residue ?? 0);
  const currentResidue = getCursorDryMotCount();
  const session = new MiniGameSession({ id: 1 });
  if (!popup) session.dispatch({ type: 'confirm' });
  const st = { visual: createSteamVisual(currentResidue), holdStamp: null, pressRevision: 0,
    art: { entries: [0, 1, 2, 3, 4, 5].map(i => sprites.get(`s/_SPR_M_1_0${i}`)),
      toolEntry: sprites.get('s/_SPR_M_1_06'), mirror: {}, toolImgs: [{}],
      steamPixels: Array.from({ length: 6 }, () => []) }, lastDraw: null };
  let time = 100105, paint;
  const ctl = createMiniGameController(session, { nativeDryerInput: native, autoStart: false,
    now: () => time, scheduler: { requestFrame: () => 1, cancelFrame() {} },
    onPaint: (snapshot, options) => paint?.(snapshot, options) });
  const context = vm.createContext({ ensureSteam: () => st, ctl, session,
    frameCtx: () => ({ drawImage() {} }), paintDimmedBackground() {},
    buildSteamDrawList, steamVisualAdvanceAfterPaint, STEAM_ALPHA,
    paintSteamImageAlpha() {}, nativeDryerInitialPaintAck: false,
    setCursorDryMotCount });
  vm.runInContext(`${paintSource}\nthis.paint = paintSteam;`, context);
  paint = context.paint;
  return { session, ctl, st,
    frame(ms = 50) { time += ms; ctl.step(); },
    repaint() { paint(session.snapshot(), { advance: false }); } };
}

test('same-held-key pointer transfer preserves count through idle draw and reheat frame1', () => {
  const h = fixture();
  h.ctl.press(0);
  for (let i = 0; i < 10; i++) h.frame();
  assert.equal(h.st.visual.renderCount, 10);
  h.ctl.routeKeyEvent(key(6)); h.ctl.press(1); h.frame();
  assert.equal(h.st.visual.renderCount, 11, 'occupied pointer retarget must not reset _iPlayMotCnt');
  // Approved ROP1-B97 (S13-02): key 6 never owned the latch, so its UP
  // cannot end the pointer-started Enter hold. The latched OK release does.
  const pending = h.ctl._pendingNativeKey;
  const holding = h.session.holding;
  h.ctl.routeKeyUp(key(6));
  assert.equal(h.ctl._pendingNativeKey, pending);
  assert.deepEqual(h.session.holding, holding);
  h.ctl.routeKeyUp({ key: 'Enter', code: 'Enter' });
  h.ctl.routeKeyEvent(key(4)); h.ctl.press(1); h.frame();
  h.ctl.routeKeyUp(key(4));
  assert.equal(h.st.visual.renderCount, 12);
  assert.equal(h.st.visual.toolFrame, 1, 'idle normalized frame0 is incremented on the twelfth draw');
  h.ctl.press(1); h.frame();
  assert.equal(h.st.lastDraw.tool.frame, 1, 'new OK resets the counter, not the stored tool frame');
  assert.equal(h.st.visual.renderCount, 1);
  // Approved ROP1-B43 (S13-V01): cell 1 heats independently and does not inherit cell 0's 500ms hold
  assert.deepEqual(h.session.heat, [500, 0, 0, 0, 0, 0]);
});

test('one admitted OK revision survives repeated keydown and held pointer retarget', () => {
  const h = fixture();
  assert.equal(h.ctl._nativeDryerPressRevision, 0);
  h.ctl.routeKeyEvent(key(5));
  assert.equal(h.ctl._nativeDryerPressRevision, 1);
  h.ctl.routeKeyEvent(key(5)); h.ctl.routeKeyEvent(key(6)); h.ctl.press(1);
  assert.equal(h.ctl._nativeDryerPressRevision, 1);
});

test('release then new OK at the same clock has a distinct revision despite identical startMs', () => {
  const h = fixture();
  h.ctl.press(0);
  const firstStart = h.session.holding.startMs;
  h.ctl.release({ keyRelease: true }); h.ctl.press(0);
  assert.equal(h.session.holding.startMs, firstStart);
  assert.equal(h.ctl._nativeDryerPressRevision, 2);
  h.frame();
  assert.equal(h.st.visual.renderCount, 1);
});

test('reserved direction blocks both key OK and pointer-synthesized OK revisions', () => {
  const h = fixture();
  h.ctl.routeKeyEvent(key(6)); h.ctl.routeKeyEvent(key(5)); h.ctl.press(1);
  assert.equal(h.ctl._nativeDryerPressRevision, 0);
  assert.equal(h.session.holding, null);
  h.frame(); h.ctl.routeKeyEvent(key(5));
  assert.equal(h.ctl._nativeDryerPressRevision, 1);
});

test('admitted popup OK resets the native draw counter once without creating a hold', () => {
  const h = fixture({ popup: true });
  h.ctl.routeKeyEvent(key(5)); h.ctl.routeKeyEvent(key(5));
  assert.equal(h.ctl._nativeDryerPressRevision, 1);
  assert.equal(h.session.holding, null);
  h.frame();
  assert.equal(h.session.popup, -1);
});

test('nonadvancing redraw does not consume another draw count or repeat a reset', () => {
  const h = fixture(); h.ctl.press(0); h.frame(); h.frame();
  const before = { ...h.st.visual };
  h.repaint(); h.repaint();
  assert.deepEqual({ ...h.st.visual }, before);
});

test('legacy callers keep the previous hold-stamp reset policy', () => {
  const h = fixture({ native: false }); h.ctl.press(0);
  h.frame(); h.frame(); h.frame();
  h.ctl.release(); h.ctl.press(1); h.frame();
  assert.equal(h.st.visual.renderCount, 1);
  assert.equal(h.ctl._nativeDryerPressRevision ?? 0, 0);
});

// MiniGame_Render 0x54d88 (0x55540..0x5556c) increments _iPlayMotCnt on EVERY
// Dry render, including the loader-owned cold initial paint (LoadFrame_Process
// 0x4d7ec / 0x4d740..0x4d750 -> 0x4d69c -> timerCB 0x56898). CLR (0x54304)
// dismisses the intro popup without resetting _iPlayMotCnt.
test('S13-02: loader first paint advances renderCount; CLR plus 2 idle frames advances tool frame to 1', () => {
  const h = fixture({ popup: true });
  assert.equal(h.st.visual.renderCount, 0);
  assert.equal(h.st.visual.toolFrame, 0);

  // Loader-owned initial render under popup0 advances renderCount from 0 to 1
  h.repaint();
  assert.equal(h.st.visual.renderCount, 1);
  assert.equal(h.st.visual.toolFrame, 0);

  // Incidental non-advancing redraws do not advance again
  h.repaint();
  assert.equal(h.st.visual.renderCount, 1);

  // CLR (Escape) dismisses intro popup without resetting _iPlayMotCnt (0x54304)
  h.ctl.routeKeyEvent({ key: 'Escape', code: 'Escape' });

  // 1 ACK render + 2 idle renders = 3 scheduled frames -> renderCount reaches 4, advancing toolFrame to 1
  h.frame(); // ACK render: consumes CLR, popup becomes -1, renderCount=2, toolFrame=0
  assert.equal(h.session.popup, -1);
  assert.equal(h.st.visual.renderCount, 2);
  assert.equal(h.st.visual.toolFrame, 0);

  h.frame(); // idle frame 1: renderCount=3, toolFrame=0
  assert.equal(h.st.visual.renderCount, 3);
  assert.equal(h.st.visual.toolFrame, 0);

  h.frame(); // idle frame 2: renderCount=4, toolFrame=1 (4 % 4 === 0)
  assert.equal(h.st.visual.renderCount, 4);
  assert.equal(h.st.visual.toolFrame, 1);

  // Holding OK resets renderCount at 0x54074, but preserves stored toolFrame=1
  h.ctl.routeKeyEvent(key(5));
  h.ctl.press(0);
  h.frame();
  assert.equal(h.st.visual.renderCount, 1);
  assert.equal(h.st.visual.toolFrame, 1);
  assert.equal(h.st.lastDraw.tool.frame, 1);

  // VFS sprite record 440 s/_SPR_M_1_06 seq1 frame 1 has offset (-5, -11).
  // Selection 0 origin (88, 162) + (-5, -11) = child0 at (83, 151).
  const part = h.st.lastDraw.tool.parts[0];
  assert.equal(h.st.lastDraw.tool.x + part.x, 83);
  assert.equal(h.st.lastDraw.tool.y + part.y, 151);
});

// Cursor_drawCursor 0x30c48..0x30c5c and MiniGame_Render 0x55540..0x5556c share GOT
// entry 0x76984 -> _iPlayMotCnt 0x870b4. LoadRes/Initialize preserves entry residues 0..3.
// Initial loader paint advances once; CLR acknowledgement advances once; next held OK resets
// renderCount to 0 while preserving stored toolFrame.
for (const residue of [0, 1, 2, 3]) {
  test(`S13-02: entry residue ${residue}: CLR dismissal then held OK draws expected tool phase`, () => {
    const h = fixture({ popup: true, residue });
    assert.equal(h.st.visual.renderCount, residue);
    assert.equal(h.st.visual.toolFrame, 0);

    // Loader-owned initial render advances renderCount by 1
    h.repaint();
    assert.equal(h.st.visual.renderCount, residue + 1);

    // CLR (Escape) dismisses popup without resetting _iPlayMotCnt (0x54304)
    h.ctl.routeKeyEvent({ key: 'Escape', code: 'Escape' });

    // 1 ACK render consumes CLR -> popup becomes -1, renderCount becomes residue + 2
    h.frame();
    assert.equal(h.session.popup, -1);
    assert.equal(h.st.visual.renderCount, residue + 2);

    // Next held OK: newly accepted OK resets renderCount to 0 at 0x54074, but preserves stored toolFrame
    h.ctl.routeKeyEvent(key(5));
    h.ctl.press(0);
    h.frame();

    assert.equal(h.st.visual.renderCount, 1);
    const expectedFrame = residue === 2 ? 1 : 0;
    const expectedY = expectedFrame === 1 ? 151 : 149;

    assert.equal(h.st.visual.toolFrame, expectedFrame);
    assert.equal(h.st.lastDraw.tool.frame, expectedFrame);

    // VFS record 440 s/_SPR_M_1_06 seq1:
    // frame 0 has offset (-5, -13) -> (88 - 5, 162 - 13) = (83, 149)
    // frame 1 has offset (-5, -11) -> (88 - 5, 162 - 11) = (83, 151)
    const part = h.st.lastDraw.tool.parts[0];
    assert.equal(h.st.lastDraw.tool.x + part.x, 83);
    assert.equal(h.st.lastDraw.tool.y + part.y, expectedY);
  });
}

test('S13-02: owner handoffs retain the shared cursor/Dry counter', () => {
  // Native Cursor_drawCursor 0x30c48..0x30c5c and MiniGame_Render 0x55540..0x5556c
  // share GOT 0x76984 -> _iPlayMotCnt 0x870b4.
  const input = new NativeCursorInput();
  input.syncMovementMode('foot'); // Cursor_ChangeFootCursor 0x2fd74 resets counter to 0
  assert.equal(getCursorDryMotCount(), 0);

  // Two real foot paint receipts advance the counter to 2
  input.setMovement(2, 1, 'foot');
  assert.equal(input.movementPainted({ sequence: input.sequence, frame: 0, mode: 'foot', motion: 2, direction: 1 }), true);
  assert.equal(getCursorDryMotCount(), 1);

  input.setMovement(2, 1, 'foot');
  assert.equal(input.movementPainted({ sequence: input.sequence, frame: 0, mode: 'foot', motion: 2, direction: 1 }), true);
  assert.equal(getCursorDryMotCount(), 2);

  // Dry owner mounted with no explicit override inherits residue 2
  const h = fixture({ popup: true, inheritCounter: true });
  assert.equal(h.st.visual.renderCount, 2);
  assert.equal(h.st.visual.toolFrame, 0);

  // Initial loader paint advances count 2 -> 3
  h.repaint();
  assert.equal(h.st.visual.renderCount, 3);
  assert.equal(getCursorDryMotCount(), 3);

  // CLR dismissal ACK advances count 3 -> 4; 4%4===0 advances toolFrame to 1
  h.ctl.routeKeyEvent({ key: 'Escape', code: 'Escape' });
  h.frame();
  assert.equal(h.st.visual.renderCount, 4);
  assert.equal(h.st.visual.toolFrame, 1);
  assert.equal(getCursorDryMotCount(), 4);

  // Next held OK resets renderCount to 0 at 0x54074, but preserves stored toolFrame 1
  h.ctl.routeKeyEvent(key(5));
  h.ctl.press(0);
  h.frame();
  assert.equal(h.st.visual.renderCount, 1);
  assert.equal(h.st.visual.toolFrame, 1);
  assert.equal(h.st.lastDraw.tool.frame, 1);
  assert.equal(h.st.lastDraw.tool.y + h.st.lastDraw.tool.parts[0].y, 151);
});

test('S13-02: idle foot cursor paints advance shared counter to mounted Dry without injected movement', () => {
  // Native Cursor_drawCursor 0x30c48..0x30c5c routes type 2 motion 0 (idle foot cursor)
  // to increment GOT 0x76984 -> _iPlayMotCnt 0x870b4, excluding motion 1 and 3.
  const input = new NativeCursorInput();
  input.syncMovementMode('foot'); // Cursor_ChangeFootCursor 0x2fd74 resets counter to 0
  assert.equal(getCursorDryMotCount(), 0);
  assert.equal(input.movement, null, 'idle cursor has no injected movement');

  // Two scheduled idle foot paints advance counter to 2
  assert.equal(input.idlePainted({ mode: 'foot', motion: 0, sequence: input.sequence }), true);
  assert.equal(getCursorDryMotCount(), 1);

  assert.equal(input.idlePainted({ mode: 'foot', motion: 0, sequence: input.sequence }), true);
  assert.equal(getCursorDryMotCount(), 2);

  // Excluded motions 1 and 3 do not increment counter
  assert.equal(input.idlePainted({ mode: 'foot', motion: 1, sequence: input.sequence }), false);
  assert.equal(input.idlePainted({ mode: 'foot', motion: 3, sequence: input.sequence }), false);
  assert.equal(getCursorDryMotCount(), 2);

  // Non-foot modes do not increment counter
  assert.equal(input.idlePainted({ mode: 'examine', motion: 0, sequence: input.sequence }), false);
  assert.equal(getCursorDryMotCount(), 2);

  // Dry owner mounted with no explicit override inherits residue 2
  const h = fixture({ popup: true, inheritCounter: true });
  assert.equal(h.st.visual.renderCount, 2);
  assert.equal(h.st.visual.toolFrame, 0);

  // Initial loader paint advances count 2 -> 3
  h.repaint();
  assert.equal(h.st.visual.renderCount, 3);
  assert.equal(getCursorDryMotCount(), 3);

  // CLR dismissal ACK advances count 3 -> 4; 4%4===0 advances toolFrame to 1
  h.ctl.routeKeyEvent({ key: 'Escape', code: 'Escape' });
  h.frame();
  assert.equal(h.st.visual.renderCount, 4);
  assert.equal(h.st.visual.toolFrame, 1);
  assert.equal(getCursorDryMotCount(), 4);

  // Next held OK resets renderCount to 0 at 0x54074, but preserves stored toolFrame 1
  h.ctl.routeKeyEvent(key(5));
  h.ctl.press(0);
  h.frame();
  assert.equal(h.st.visual.renderCount, 1);
  assert.equal(h.st.visual.toolFrame, 1);
  assert.equal(h.st.lastDraw.tool.frame, 1);
  assert.equal(h.st.lastDraw.tool.y + h.st.lastDraw.tool.parts[0].y, 151);
});

test('S13-02: production receipt path adopts session input when nativeCursorOwner is null, preserving guards', () => {
  // Extract production currentNativeCursorOwner, nativeCursorPaintReceipt, finishNativeCursorPaint from src/app.js
  const input = new NativeCursorInput();
  const session = {
    gamePack: { id: 1 },
    snapshot: () => ({ error: null, wait: null, queue: [], cursor: { x: 50, y: 50 }, mapId: 0 }),
    nativeCursorInput: input,
    nativeDirectionKeys: undefined,
  };
  let nativeCursorOwner = null;
  const c = vm.createContext({
    get nativeCursorOwner() { return nativeCursorOwner; },
    set nativeCursorOwner(v) { nativeCursorOwner = v; },
    gate: { isCurrent: token => token === 1 },
    request: 1,
    session,
    NativeCursorInput,
    isRoomIdle: snap => snap.wait === null,
    maps: new Map([[0, {}]]),
  });
  vm.runInContext(hostFunctions(['currentNativeCursorOwner', 'nativeCursorPaintReceipt', 'finishNativeCursorPaint']), c);

  setCursorDryMotCount(0);
  assert.equal(getCursorDryMotCount(), 0);
  assert.equal(nativeCursorOwner, null, 'nativeCursorOwner is initially null');

  // 1. Incidental-paint guard: scheduled === false emits no receipt and does not adopt owner
  assert.equal(c.nativeCursorPaintReceipt({ map: { cursor: { mode: 'foot' } } }, false), null);
  assert.equal(nativeCursorOwner, null);

  // 2. Hidden-paint guard: map.cursor null emits no receipt and does not adopt owner
  assert.equal(c.nativeCursorPaintReceipt({ map: { cursor: null } }, true), null);
  assert.equal(nativeCursorOwner, null);

  // 3. Covered-paint guard: covered === true emits no receipt and does not adopt owner
  assert.equal(c.nativeCursorPaintReceipt({ map: { cursor: { mode: 'foot' }, covered: true } }, true), null);
  assert.equal(nativeCursorOwner, null);

  // 4. Other-pack guard: gamePack !== 1 emits no receipt and does not adopt owner
  session.gamePack.id = 2;
  assert.equal(c.nativeCursorPaintReceipt({ map: { cursor: { mode: 'foot' } } }, true), null);
  assert.equal(nativeCursorOwner, null);
  session.gamePack.id = 1;

  // 5. Eligible scheduled idle foot paint: adopts session input into owner and emits idle receipt
  const receipt = c.nativeCursorPaintReceipt({ map: { cursor: { mode: 'foot' } } }, true);
  assert.ok(receipt);
  assert.ok(nativeCursorOwner, 'existing session input adopted into nativeCursorOwner');
  assert.equal(receipt.owner, nativeCursorOwner);
  assert.equal(receipt.idle.mode, 'foot');
  assert.equal(receipt.idle.motion, 0);

  // Paint acknowledgment advances shared counter 0 -> 1
  assert.equal(c.finishNativeCursorPaint(receipt, 1), false);
  assert.equal(getCursorDryMotCount(), 1);

  // Second scheduled idle foot paint advances counter 1 -> 2
  const receipt2 = c.nativeCursorPaintReceipt({ map: { cursor: { mode: 'foot' } } }, true);
  assert.equal(c.finishNativeCursorPaint(receipt2, 1), false);
  assert.equal(getCursorDryMotCount(), 2);

  // 6. Stale guard: mismatched token rejects finish and leaves counter unchanged
  const receipt3 = c.nativeCursorPaintReceipt({ map: { cursor: { mode: 'foot' } } }, true);
  assert.equal(c.finishNativeCursorPaint(receipt3, 999), false);
  assert.equal(getCursorDryMotCount(), 2);

  // 7. Dry handoff inherits residue 2 from initial/scripted idle foot paints without injected movement
  const h = fixture({ popup: true, inheritCounter: true });
  assert.equal(h.st.visual.renderCount, 2, 'Dry inherits residue 2 from idle foot paints');
  assert.equal(h.st.visual.toolFrame, 0);

  // Loader paint advances count 2 -> 3
  h.repaint();
  assert.equal(h.st.visual.renderCount, 3);
  assert.equal(getCursorDryMotCount(), 3);

  // CLR dismissal ACK advances count 3 -> 4; 4%4===0 advances toolFrame to 1
  h.ctl.routeKeyEvent({ key: 'Escape', code: 'Escape' });
  h.frame();
  assert.equal(h.st.visual.renderCount, 4);
  assert.equal(h.st.visual.toolFrame, 1);
  assert.equal(getCursorDryMotCount(), 4);

  // Next held OK resets renderCount to 0 at 0x54074, but preserves stored toolFrame 1
  h.ctl.routeKeyEvent(key(5));
  h.ctl.press(0);
  h.frame();
  assert.equal(h.st.visual.renderCount, 1);
  assert.equal(h.st.visual.toolFrame, 1);
  assert.equal(h.st.lastDraw.tool.frame, 1);
  assert.equal(h.st.lastDraw.tool.y + h.st.lastDraw.tool.parts[0].y, 151);

  // 8. Confirmation motion 1 exclusion: does not increment counter
  input.pressOk('foot', 4);
  const okReceipt = c.nativeCursorPaintReceipt({ map: { cursor: { mode: 'foot' } } }, true);
  assert.ok(okReceipt.motion);
  c.finishNativeCursorPaint(okReceipt, 1);
  assert.equal(getCursorDryMotCount(), 1);
});

test('S13-02: toolFrame normalizes to drawnFrame on advancing paints (wrap and release-to-idle)', () => {
  // SS_DrawSpriteColl 0x5cf6c..0x5cf90 returns normalized frame, and MiniGame_Render 0x55544
  // unconditionally stores it back before the fourth-paint check.
  // Held frame 5 (seq1 has 5 frames 0..4) with count 20 normalizes to drawn 0,
  // incremented to 21 (21 % 4 !== 0), so stored becomes 0.
  const heldWrap = steamVisualAdvanceAfterPaint({ toolFrame: 5, renderCount: 20 }, 0);
  assert.deepEqual(heldWrap, { toolFrame: 0, renderCount: 21 });

  // Release to idle: idle seq0 has 1 frame (frame 0).
  // Stored frame 2 normalizes to drawn 0; paint 5 -> 6 retains stored 0.
  const idleRelease = steamVisualAdvanceAfterPaint({ toolFrame: 2, renderCount: 5 }, 0);
  assert.deepEqual(idleRelease, { toolFrame: 0, renderCount: 6 });
});

// MiniGame_checkTouchPoint 0x533e8, MiniGame_KeyPressed 0x54010, MiniGame_KeyProc 0x543d8
// Approved ROP1-B43 (S13-V01): second touch releases old cell with cooling timestamp and heats new cell independently
test('Approved ROP1-B43 (S13-V01): retargeted second touch releases old cell and heats new cell independently', () => {
  const h = fixture();
  h.ctl.press(0);
  for (let i = 0; i < 29; i++) h.frame(55);
  // Heat on region0 after 29 frames of 55ms = 1595ms
  assert.equal(h.session.heat[0], 1595);
  assert.equal(h.session.heat[1], 0);

  // Second touch on region1 while keeping first held releases region0 and starts region1 independently
  h.ctl.press(1);
  assert.notEqual(h.session.snapshot().releasedAt[0], null, 'region0 is released when touch moves to region1');
  h.frame(55);
  // Region1 has only heated for 55ms (<=400ms threshold -> 0ms), not inheriting 1595ms from region0
  assert.equal(h.session.heat[0], 1595);
  assert.equal(h.session.heat[1], 0);
});


