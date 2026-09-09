/** GAME-PACK 4 (RoP4) minigame-surface tests: the op34/op38 UI seam.
 *
 * Proves the browser-shell gap is closed IN-PROCESS (no images, no browser —
 * board state, verdicts, dispatched event ids and counts only):
 * - the block puzzle mounts from the op34 hand-off, plays to a WIN and to a
 *   LOSS through the surface's tile injector, and resolves exactly once
 *   (d8 on win, d9 on lose — the reversed polarity, opposite the recon).
 * - the full round trip through the REAL VM: op34 launches (wait
 *   'minigame'), the surface mirrors + plays, the sampled bool commits via
 *   `resolveMinigame`, the d8/d9 dispatch fires CheckAndDoEvent, and the VM
 *   continues into the marked chunk. Same for op38/QTE (da on tap, db on
 *   timeout) through `resolveQte`.
 * - preserved shapes: MicroScope has no in-game verdict (its native end is
 *   the clock's FinishMiniGame(false) -> d9, and advances WRAP at the
 *   per-idx limit 2/3), DoorBlock FSM6 and Lock FSM3 lose arms stay
 *   unreachable (throwing), KeyPad routes only the session's open
 *   bit/cell injectors + `attempt` (band-table entry points still throw).
 * - unfitted geometry stays unfitted: band-edge strictness is pinned and the
 *   win path drives `pressTile`/`moveTile` directly, never a rounding rule.
 *
 * The host module (`src/game/rop4/minigame-host.js`) and the VM are READ
 * here, never edited; the surface (`src/render/rop4/minigame-ui.js`,
 * `src/render/rop4/qte.js`) follows their contracts unchanged.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

import { RoP4GameSession } from '../src/game/rop4/vm-rop4.js';
import {
  mountMinigame,
  mirrorLaunchOf,
  describe,
  bandMapX,
  bandMapY,
} from '../src/render/rop4/minigame-ui.js';
import { mountQteDriver, describeQte, POLL_ORDER_QTE_FIRST } from '../src/render/rop4/qte.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const vectors = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'rop4-minigame-ui', 'vectors.json'), 'utf8'));

function freshSession(maps) {
  return new RoP4GameSession({
    maps,
    sprites: [],
    imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: { id: 4 },
    clearCount: 0,
  });
}

function inertFuncChunks(count, special) {
  const chunks = [];
  for (let id = 0; id < count; id += 1) {
    chunks.push({ id, hex: special.get(id) ?? '11' });
  }
  return chunks;
}

function refCondChunks(count) {
  const chunks = [];
  for (let id = 0; id < count; id += 1) {
    chunks.push({ id, hex: id.toString(16).padStart(2, '0') });
  }
  return chunks;
}

// ---------------------------------------------------------------------------
// 1. Block puzzle: mounted, won, lost, exactly once.
// ---------------------------------------------------------------------------

test('rop4 ui: block puzzle mounts from the op34 hand-off and wins to d8 exactly once', () => {
  const v = vectors.blockWin;
  const mount = mountMinigame({
    gameIdx: v.gameIdx, prompt: null, winEvt: v.winEvt, loseEvt: v.loseEvt, data: { row: [...v.row] },
  });
  assert.equal(mount.family, 'block');
  const before = mount.describe();
  assert.equal(before.solved, false);
  assert.equal(before.moves, 20);
  assert.equal(before.state, 'live');
  assert.deepEqual(before.winEvt, 21);
  assert.deepEqual(before.loseEvt, 22);
  let terminal = null;
  for (const { a, b } of v.moves) {
    const out = mount.input.pressTile(a, b);
    assert.equal(out.moved, true, `press (${a},${b}) slides`);
    if (out.result) terminal = out.result;
  }
  // The verdict TRANSITION is sampled synchronously with the latching press.
  assert.deepEqual(terminal, { bool: true, event: 21, trigger: 0xff }, 'win routes to d8');
  assert.equal(mount.isResolved(), true);
  assert.equal(mount.session.resolveCount, 1);
  assert.equal(mount.session.dispatches.length, 1);
  assert.equal(mount.describe().state, 'resolved');
  assert.equal(mount.describe().solved, true);
  // Exactly once: the transition is consumed, post-verdict input rejected.
  assert.equal(mount.takeResult(), null);
  assert.equal(mount.input.pressTile(0, 0).moved, false);
  assert.equal(mount.session.resolveCount, 1);
});

test('rop4 ui: block puzzle loses to d9 on budget exhaustion, exactly once', () => {
  const v = vectors.blockLoss;
  const mount = mountMinigame({
    gameIdx: v.gameIdx, prompt: null, winEvt: v.winEvt, loseEvt: v.loseEvt,
    data: { row: [...v.row], moves: v.movesOverride },
  });
  const out = mount.input.pressTile(v.burn.a, v.burn.b);
  assert.equal(out.moved, true);
  assert.deepEqual(out.result, { bool: false, event: 22, trigger: 0xff }, 'loss routes to d9');
  assert.equal(mount.session.fsm, 3);
  assert.equal(mount.session.resolveCount, 1);
  assert.equal(mount.takeResult(), null);
});

test('rop4 ui: touch bands stay unfitted — strict edges pinned, win drives tiles directly', () => {
  // Tile-centre bytes coincide with the band edges: strict `>` keeps the
  // centre ON the lower band. No rounding rule is baked in anywhere.
  assert.equal(bandMapY(100 + 0x20, 100), 1, 'py == oy+0x20 stays band 1');
  assert.equal(bandMapY(100 + 0x21, 100), 2);
  assert.equal(bandMapX(50 + 0x13, 50), 1, 'px == ox+0x13 stays band 1');
  assert.equal(bandMapX(50 + 0x14, 50), 2);
  // The frozen win path uses pressTile (moveTile) only — pressTouch never
  // fires in this file's win/loss drives (device pass owns the fit).
  const v = vectors.blockWin;
  const mount = mountMinigame({
    gameIdx: v.gameIdx, prompt: null, winEvt: v.winEvt, loseEvt: v.loseEvt, data: { row: [...v.row] },
  });
  for (const { a, b } of v.moves) mount.input.pressTile(a, b);
  assert.equal(mount.isResolved(), true);
});

// ---------------------------------------------------------------------------
// 2. Full round trip through the real VM: op34 -> surface -> d8/d9 -> chunk.
// ---------------------------------------------------------------------------

function keypadTripMap() {
  const v = vectors.vmRoundTrip;
  const funcs = inertFuncChunks(10, new Map([
    [0, v.op34.funcHex],
    [v.op34.d8, v.winMarker.funcHex],
    [v.op34.d9, v.loseMarker.funcHex],
  ]));
  return {
    id: v.mapId,
    imageId: 0,
    doors: [],
    functions: { count: 10, chunks: funcs },
    conditions: { count: 10, chunks: refCondChunks(10) },
    strings: { count: 1, entries: [{ id: 7, text: 'TWOTEN', hex: null }] },
  };
}

test('rop4 ui round trip: op34 launches, surface wins, d8 dispatches into the win chunk', () => {
  const v = vectors.vmRoundTrip;
  const session = freshSession([keypadTripMap()]);
  const snap = session.loadMap(v.mapId);
  assert.equal(snap.wait, 'minigame', 'op34 parks the minigame wait');
  assert.equal(session.minigame.gameIdx, 7);
  assert.equal(session.minigame.winEvt, 8, 'd8 stored as WIN');
  assert.equal(session.minigame.loseEvt, 9, 'd9 stored as LOSE');
  const launchFx = session.effects.find((e) => e.type === 'minigameLaunch');
  assert.deepEqual([launchFx.gameIdx, launchFx.winEvt, launchFx.loseEvt], [7, 8, 9]);

  // Surface mirrors the parked session (mount-time: unlatched, unplayed)
  // and plays the stub's own verdict path to a win.
  const launch = mirrorLaunchOf(session.minigame);
  assert.equal(launch.data.answer, 'TWOTEN');
  const mount = mountMinigame(launch);
  assert.equal(mount.describe().family, 'keypad');
  const play = mount.input.submit('TWOTEN');
  assert.deepEqual(play.result, { bool: true, event: 8, trigger: 0xff }, 'surface samples the d8 transition');
  assert.equal(mount.takeResult(), null, 'transition consumed once');

  // Host commits the sampled bool; the VM fires CheckAndDoEvent(0xFF, d8).
  session.resolveMinigame(true);
  const verdict = session.effects.find((e) => e.type === 'minigameVerdict');
  assert.deepEqual([verdict.win, verdict.event, verdict.trigger], [true, 8, 255]);
  assert.equal(session.game.menuByte4, 1, 'VM continued into the F8 win chunk');
  assert.equal(session.minigame, null);
  assert.equal(session.wait, null);
  assert.throws(() => session.resolveMinigame(true), /not waiting for minigame/, 'verdict is one-shot at the VM seam too');
});

test('rop4 ui round trip: op34 launches, surface loses, d9 dispatches into the lose chunk', () => {
  const v = vectors.vmRoundTrip;
  const session = freshSession([keypadTripMap()]);
  assert.equal(session.loadMap(v.mapId).wait, 'minigame');
  const mount = mountMinigame(mirrorLaunchOf(session.minigame));
  const play = mount.input.submit('WRONG');
  assert.deepEqual(play.result, { bool: false, event: 9, trigger: 0xff }, 'surface samples the d9 transition');
  session.resolveMinigame(false);
  const verdict = session.effects.find((e) => e.type === 'minigameVerdict');
  assert.deepEqual([verdict.win, verdict.event, verdict.trigger], [false, 9, 255]);
  assert.equal(session.game.menuByte4, 0, 'VM continued into the F9 lose chunk');
});

// ---------------------------------------------------------------------------
// 3. QTE driver: scene 51's route, through the real op38.
// ---------------------------------------------------------------------------

function qteTripMap() {
  const v = vectors.qteRoundTrip;
  const funcs = inertFuncChunks(14, new Map([
    [0, v.op38.funcHex],
    [v.op38.da, v.winMarker.funcHex],
    [v.op38.db, v.loseMarker.funcHex],
  ]));
  return {
    id: v.mapId,
    imageId: 0,
    doors: [],
    functions: { count: 14, chunks: funcs },
    conditions: { count: 14, chunks: refCondChunks(14) },
    strings: { count: 0, entries: [] },
  };
}

test('rop4 ui: QTE driver taps to da through the real op38 (poll order pinned)', () => {
  assert.ok(POLL_ORDER_QTE_FIRST.qtePoll < POLL_ORDER_QTE_FIRST.minigameTick, 'QTE @0x8ad50 polled before minigame tick @0x8ada8');
  const v = vectors.qteRoundTrip;
  const session = freshSession([qteTripMap()]);
  assert.equal(session.loadMap(v.mapId).wait, 'qte', 'op38 parks the qte wait');
  assert.deepEqual(
    [session.qte.kind, session.qte.aux, session.qte.winEvt, session.qte.loseEvt],
    [4, 1, 12, 13],
    'da=12 WIN, db=13 LOSE (recon evtFail/evtSucc swapped)',
  );
  const driver = mountQteDriver(session.qte, (bool) => session.resolveQte(bool));
  assert.equal(describeQte(session.qte).kind, 4);
  assert.deepEqual(driver.tap(), { ok: true, flag: true });
  const done = driver.commit();
  assert.equal(done.win, true);
  const verdict = session.effects.find((e) => e.type === 'qteVerdict');
  assert.deepEqual([verdict.win, verdict.event, verdict.trigger], [true, 12, 255]);
  assert.equal(session.game.menuByte4, 1, 'VM continued into the F12 win chunk');
  assert.equal(session.qte, null);
  assert.throws(() => driver.commit(), /exactly once/, 'QTE verdict commits once');
});

test('rop4 ui: QTE driver timeout falls to db', () => {
  const v = vectors.qteRoundTrip;
  const session = freshSession([qteTripMap()]);
  assert.equal(session.loadMap(v.mapId).wait, 'qte');
  const driver = mountQteDriver(session.qte, (bool) => session.resolveQte(bool));
  assert.deepEqual(driver.expire(), { ok: true, flag: false }, 'timeout leaves the init-0 fail path');
  const done = driver.commit();
  assert.equal(done.win, false);
  const verdict = session.effects.find((e) => e.type === 'qteVerdict');
  assert.deepEqual([verdict.win, verdict.event, verdict.trigger], [false, 13, 255]);
  assert.equal(session.game.menuByte4, 0, 'VM continued into the F13 lose chunk');
});

// ---------------------------------------------------------------------------
// 4. Preserved shapes: no-verdict, dead arms, fail-closed stub.
// ---------------------------------------------------------------------------

test('rop4 ui: MicroScope wraps at its per-idx limit, has no in-game verdict, clock-loses to d9', () => {
  const mount = mountMinigame({ gameIdx: 2, prompt: null, winEvt: 8, loseEvt: 9, data: { variant: 1 } });
  const view = mount.describe();
  assert.equal(view.family, 'microscope');
  assert.deepEqual(view.pattern, [9, 8, 5, 6]);
  assert.equal(view.cellCode, 6);
  assert.ok(mount.input.advance().ok);
  assert.ok(mount.input.advance().ok);
  assert.equal(mount.describe().focus, 2, 'idx 2 limit is 2 (per-idx limit — the old uniform 3 was a divergence)');
  assert.ok(mount.input.panLeft().ok && mount.input.panRight().ok, 'pans work in states 2/3');
  assert.ok(mount.input.advance().ok, 'at the limit the next advance RESETS (wraps) instead of dead-ending');
  assert.equal(mount.describe().focus, 0, 'the wrap restarts the card');
  assert.throws(() => mount.session.resolve(), /no verdict/, 'resolve() throws: no in-game Result caller');
  const lost = mount.input.clockLose();
  assert.deepEqual(lost.result, { bool: false, event: 9, trigger: 0xff }, 'the clock arm dispatches d9 (finish(false) — H1/timer4 contract)');
  assert.deepEqual(mount.takeResult(), null, 'the clock transition consumed once');
  assert.equal(mount.session.resolveCount, 1);
});

test('rop4 ui: DoorBlock and Lock lose arms stay dead (no surface path)', () => {
  const door = mountMinigame({ gameIdx: 4, prompt: null, winEvt: 8, loseEvt: 9, data: {} });
  assert.throws(() => door.session.tryEnterFsm6(), /dead code/, 'DoorBlock FSM6 unreachable');
  assert.ok(!('tryEnterFsm6' in door.input), 'surface exposes no FSM6 path');
  const lock = mountMinigame({ gameIdx: 10, prompt: null, winEvt: 8, loseEvt: 9, data: { password: 'R14L33R22' } });
  assert.throws(() => lock.session.tryEnterFsm3(), /dead code/, 'Lock FSM3 unreachable');
  assert.ok(!('tryEnterFsm3' in lock.input), 'surface exposes no FSM3 path');
});

test('rop4 ui: KeyPad ships as the fail-closed stub (injectors throw, attempt only)', () => {
  const mount = mountMinigame({ gameIdx: 8, prompt: 'joy', winEvt: 8, loseEvt: 9, data: { answer: 'joy' } });
  assert.throws(() => mount.session.injectPad(), /UNKNOWN/);
  assert.throws(() => mount.session.injectWheel(), /UNKNOWN/);
  assert.throws(() => mount.session.injectTouch(), /UNKNOWN/);
  assert.deepEqual(Object.keys(mount.input), ['submit', 'pressBit', 'pressCell'],
    'surface routes the session OPEN injectors (bit/cell via the native @0xad3ec table) and invents no pad/wheel/touch band entry');
  const win = mount.input.submit('joy');
  assert.deepEqual(win.result, { bool: true, event: 8, trigger: 0xff });
  const loseMount = mountMinigame({ gameIdx: 8, prompt: 'joy', winEvt: 8, loseEvt: 9, data: { answer: 'joy' } });
  assert.deepEqual(loseMount.input.submit(null).result, { bool: false, event: 9, trigger: 0xff }, 'null loses fail-closed');
});

// ---------------------------------------------------------------------------
// 5. Bonus families through the surface: DoorBlock / Synchro / Lock wins.
// ---------------------------------------------------------------------------

test('rop4 ui: DoorBlock wins in fixed-pair order to d8 (rejects recover, never lose)', () => {
  const mount = mountMinigame({
    gameIdx: 4, prompt: null, winEvt: 8, loseEvt: 9,
    data: { window: [{ type: 0, orient: 1 }, { type: 1, orient: 0 }, { type: 2, orient: 1 }] },
  });
  assert.deepEqual(mount.input.submit(), { ok: true, latched: false });
  assert.equal(mount.isResolved(), false);
  mount.input.next();
  assert.deepEqual(mount.input.submit(), { ok: true, latched: false });
  mount.input.next();
  const terminal = mount.input.submit();
  assert.deepEqual(terminal.result, { bool: true, event: 8, trigger: 0xff });
  assert.equal(mount.session.resolveCount, 1);
  assert.equal(mount.takeResult(), null);

  const rej = mountMinigame({
    gameIdx: 4, prompt: null, winEvt: 8, loseEvt: 9,
    data: { window: [{ type: 2, orient: 0 }, { type: 1, orient: 0 }, { type: 2, orient: 1 }] },
  });
  assert.deepEqual(rej.input.submit(), { ok: true, latched: false }, 'mismatch rejects to FSM4 then back to play');
  assert.equal(rej.isResolved(), false, 'reject never resolves');
  assert.equal(rej.session.resolveCount, 0);
});

test('rop4 ui: Synchro clears its cap to d8; misses drain lives to d9; save stays separate', () => {
  // Each round re-enters the answer PREFIX (entered resets per round).
  const answer = [3, 1, 4, 1, 5];
  const mount = mountMinigame({ gameIdx: 5, prompt: null, winEvt: 8, loseEvt: 9, data: { answer: [...answer] } });
  let terminal = null;
  for (const d of [3, 1, 4, 3, 1, 4, 1, 3, 1, 4, 1, 5]) {
    const out = mount.input.pressDigit(d);
    assert.equal(out.ok, true);
    if (out.result) { terminal = out.result; break; }
  }
  assert.deepEqual(terminal, { bool: true, event: 8, trigger: 0xff }, 'cap-3 clears to d8');
  assert.equal(mount.session.savedRecord, null, 'resolve never saves');

  const lose = mountMinigame({ gameIdx: 5, prompt: null, winEvt: 8, loseEvt: 9, data: { answer: [...answer] } });
  let lost = null;
  for (let i = 0; i < 5; i += 1) {
    const out = lose.input.pressDigit(1 + (i % 2));
    if (out.result) lost = out.result;
  }
  assert.deepEqual(lost, { bool: false, event: 9, trigger: 0xff }, 'five misses drain lives to d9');
  assert.equal(lose.session.resolveCount, 1);
});

test('rop4 ui: Lock opens on the decoded group to d8', () => {
  const mount = mountMinigame({ gameIdx: 10, prompt: 'R12', winEvt: 8, loseEvt: 9, data: { password: 'R12' } });
  mount.input.setTens(1);
  mount.input.digitUp();
  mount.input.digitUp();
  assert.equal(mount.describe().wheelDigit, 2);
  const terminal = mount.input.turnR();
  assert.deepEqual(terminal.result, { bool: true, event: 8, trigger: 0xff });
  assert.equal(mount.session.resolveCount, 1);
  assert.equal(mount.takeResult(), null);
});

// ---------------------------------------------------------------------------
// 6. Mirror strictness: equivalent at mount, fail-closed after play/latch.
// ---------------------------------------------------------------------------

test('rop4 ui: mirrorLaunchOf reproduces the parked launch and refuses played/latched sessions', () => {
  const v = vectors.blockWin;
  const session = freshSession([keypadTripMap()]);
  session.loadMap(vectors.vmRoundTrip.mapId);
  const launch = mirrorLaunchOf(session.minigame);
  assert.deepEqual(
    [launch.gameIdx, launch.winEvt, launch.loseEvt, launch.data.answer],
    [7, 8, 9, 'TWOTEN'],
    'keypad mirror carries the op34 routing',
  );

  const block = mountMinigame({
    gameIdx: 0, prompt: null, winEvt: 21, loseEvt: 22, data: { row: [...v.row] },
  });
  const mirrored = mirrorLaunchOf(block.session);
  assert.deepEqual(mirrored.data.row, v.row, 'block row inverts the transposed init copy exactly');
  assert.equal(mirrored.data.moves, 20);
  block.input.pressTile(2, 0);
  assert.equal(mirrorLaunchOf(block.session).data.moves, 19, 'played block mirrors the remaining budget');
  for (const { a, b } of v.moves.slice(1)) block.input.pressTile(a, b);
  assert.equal(block.isResolved(), true);
  assert.throws(() => mirrorLaunchOf(block.session), /unlatched/, 'latched sessions refuse the mirror');

  const door = mountMinigame({
    gameIdx: 4, prompt: null, winEvt: 8, loseEvt: 9,
    data: { window: [{ type: 0, orient: 1 }, { type: 1, orient: 0 }, { type: 2, orient: 1 }] },
  });
  door.input.submit();
  assert.throws(() => mirrorLaunchOf(door.session), /unplayed/, 'played DoorBlock refuses the mirror');
});
