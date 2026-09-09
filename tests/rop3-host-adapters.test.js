/** GAME-PACK 3 (RoP3) HOST-ADAPTER integration proofs (node only).
 *
 *  Pins the app-integration contract the final src/app.js + boot wiring rely on:
 *   1. the adapter index composes every surface and each one reaches the live
 *      VM through the ONE `ctx.session` seam (no direct session field access);
 *   2. the audio event mapping - only ops 91/92/28 produce cues, anything else
 *      fails closed;
 *   3. the run driver: continue loads the FULL record, restart re-inits FIRST
 *      and then loads the keep-meta record, and a missing adapter throws;
 *   4. the op18/op30 BLOCKING waits busy/release exactly on the native byte
 *      condition (`_eventManager[0x503] != 0xFF`, `_eventManager[0x5c9] != 0`);
 *   5. fail-closed: a missing saves/dgReinit adapter THROWS rather than
 *      silently no-op'ing.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  createRoP3HostAdapters,
  createRoP3RunDriver,
  ROP3_ADAPTER_LIFECYCLE,
} from '../src/ui/rop3/index.js';
import { createRoP3AudioAdapter } from '../src/ui/rop3/audio.js';
import {
  ROP3_TERMINAL_WAITS,
  createRoP3TerminalWait,
  rop3TickMovieBusy,
  classifyRoP3Effect,
} from '../src/game/rop3/boot.js';

/** One recording `ctx.session` seam + a publishing ctx, sized for every
 *  surface the pack mounts. */
function makeHost() {
  const calls = [];
  const published = [];
  const gameoverWait = createRoP3TerminalWait('gameover');
  const creditsWait = createRoP3TerminalWait('credits');
  const session = {
    titleActivate: (target) => calls.push(['titleActivate', target]),
    titleHasSave: () => false,
    titleOnPhase: (phase) => calls.push(['titleOnPhase', phase]),
    saveGameState: () => ({ game: {}, profile: { endings: [0, 0, 0, 0], options: [] }, item: { itemSlots: [] } }),
    installRunSave: (decoded, options) => calls.push(['installRunSave', decoded, options]),
    gameoverId: () => 3,
    gameoverWait: () => gameoverWait,
    gameoverFlushEndings: () => calls.push(['gameoverFlushEndings']),
    gameoverResolve: () => calls.push(['gameoverResolve']),
    creditsText: () => 'STAFF ROLL',
    creditsWait: () => creditsWait,
    creditsFinished: () => calls.push(['creditsFinished']),
    hudKey: (key) => calls.push(['hudKey', key]),
    menuTap: (x, y) => { calls.push(['menuTap', x, y]); return 'menu-tap'; },
    menuKey: (key) => { calls.push(['menuKey', key]); return 'menu-key'; },
    collectionActivate: (act, info) => calls.push(['collectionActivate', act, info]),
  };
  const hudDecoded = {
    W: 240, H: 400, pageCount: 1,
    pages: [{
      id: 0, flags: 0, x: 0, y: 0, originX: 0, originY: 0, zoneCount: 1,
      zones: [{ act: 15005, x1: 0, y1: 0, x2: 100, y2: 100, absX1: 0, absY1: 0, absX2: 100, absY2: 100 }],
    }],
  };
  const ctx = {
    ctx: null,
    canvas: null,
    publish: (key, value) => published.push([key, String(value)]),
    gameTickMs: 50,
    content: () => null,
    assets: () => null,
    touch: () => ({ 'td/T_D_MM': { pages: [null, null, null, null, { originX: 0, originY: 0, zones: [{ act: 15001, x1: 0, y1: 0, x2: 100, y2: 100 }] }] } }),
    hudTouch: () => hudDecoded,
    createPlayer: () => null,
    session,
  };
  return { ctx, session, calls, published, gameoverWait, creditsWait };
}

test('adapter index composes every surface with the uniform lifecycle', () => {
  const host = makeHost();
  const adapters = createRoP3HostAdapters(host.ctx);
  // [p3-G3] select-surface-never-mounted: 'select' JOINS the composition.
  // The op87..90 wait runs the select box + cursor + STimer inside the
  // EventMgr frame the whole time it is parked (EventMgr_drawSelect, touch
  // head @0x49878-0x4990c over the row loop @0x41dc4 `strhne`/`mvn r0,#4`),
  // so the surface must exist from mount-time, not be invented per tap.
  // Move back means: the host once again answering a select with
  // respondSelect(0) instead of the mounted surface's row walk.
  assert.deepEqual(
    Object.keys(adapters).sort(),
    // [PB-N3 audit fix] 'net' joins the composition (packet adapter,
    // mounted from this root like 'select'; its surfaces are SB-19).
    ['audio', 'collection', 'credits', 'front', 'gameover', 'hud', 'menu', 'net', 'saves', 'select', 'title'],
  );
  for (const [name, adapter] of Object.entries(adapters)) {
    for (const method of ROP3_ADAPTER_LIFECYCLE) {
      assert.equal(typeof adapter[method], 'function', `${name}.${method} must exist`);
    }
  }
});

test('every surface reaches the VM only through the single ctx.session seam', () => {
  const host = makeHost();
  const adapters = createRoP3HostAdapters(host.ctx, { only: ['title', 'hud', 'menu', 'collection'] });

  // title: title -> main menu -> start menu -> new-game-direct -> titleActivate.
  adapters.title.mount();
  assert.deepEqual(host.calls[0], ['titleOnPhase', 'title']);
  adapters.title.handleKey('OK'); // title splash -> main menu
  adapters.title.handleKey('OK'); // main menu row 0 (start) -> start menu
  adapters.title.handlePointer(50, 50); // start menu row 0 -> new-game direct (latched to render tail)
  adapters.title.paint();
  assert.ok(host.calls.some(([name, target]) => name === 'titleActivate' && target === 'new-game'),
    `title seam reached (calls=${JSON.stringify(host.calls)})`);

  // HUD band tap -> hudKey.
  adapters.hud.mount();
  adapters.hud.handlePointer(50, 50);
  assert.ok(host.calls.some(([name]) => name === 'hudKey'), 'hud seam reached');

  // in-game menu tap -> menuTap.
  adapters.menu.mount();
  adapters.menu.handlePointer(10, 20);
  assert.ok(host.calls.some(([name, x, y]) => name === 'menuTap' && x === 10 && y === 20), 'menu seam reached');

  // collection hub key -> collectionActivate.
  adapters.collection.mount();
  adapters.collection.handlePointer(15000);
  assert.ok(host.calls.some(([name]) => name === 'collectionActivate'), 'collection seam reached');
});

test('audio: only ops 91/92/28 produce cues; every other opcode fails closed', () => {
  const published = [];
  const audio = createRoP3AudioAdapter({ publish: (k, v) => published.push([k, String(v)]), createPlayer: () => null });
  // SM_initGlobal @0x8a010 leaves _iBgIdx = 0 with no clip; CheckReloadBg
  // @0x8a068 then answers 0 for a request of 0 and SM_PlayBg only arms it.
  // Use 5 (a different latch) so the cue path actually loads and plays.
  assert.deepEqual(audio.handle({ type: 'opcode', opcode: 91, operand: 5 }), [{ play: 'bgm', id: 5, loop: 1 }]);
  assert.deepEqual(audio.handle({ type: 'opcode', opcode: 92, operand: 4 }), [{ play: 'sfx', id: 4 }]);
  // op 91 release (signed byte 0xFF) stops the track; nothing else is a cue.
  assert.deepEqual(audio.handle({ type: 'opcode', opcode: 91, operand: 0xff }), [{ stop: 'bgm' }]);
  // op 28 takes ZERO operands and is a no-op when nothing is playing.
  assert.deepEqual(audio.handle({ type: 'opcode', opcode: 28 }), []);
  assert.throws(() => audio.handle({ type: 'opcode', opcode: 28, operand: 1 }), /op 28 takes ZERO operands/);
  for (const opcode of [24, 66, 67, 90, 95]) {
    assert.throws(() => audio.handle({ type: 'opcode', opcode, operand: 0 }), /not an audio opcode/,
      `opcode ${opcode} must not produce an audio cue`);
  }
});

test('effect classifier maps audio ops + the op95 QuickSave modal (and nothing else)', () => {
  assert.deepEqual(classifyRoP3Effect({ type: 'bgm', bgm: 2 }), { host: 'audio', event: { type: 'opcode', opcode: 91, operand: 2 } });
  assert.deepEqual(classifyRoP3Effect({ type: 'bgm', bgm: -1 }), { host: 'audio', event: { type: 'opcode', opcode: 91, operand: 255 } });
  assert.deepEqual(classifyRoP3Effect({ type: 'sound', a: 7 }), { host: 'audio', event: { type: 'opcode', opcode: 92, operand: 7 } });
  assert.deepEqual(classifyRoP3Effect({ type: 'bgmStop' }), { host: 'audio', event: { type: 'opcode', opcode: 28 } });
  // D-1 FIXED: popup/acquire are host surfaces only — their SFX 0 rides the
  // single `sound` effect _openRoP3Popup emits (native ONE SM_PlayEff(0,0)).
  // move back means: they map to cue again and every popup double/triple-plays.
  assert.equal(classifyRoP3Effect({ type: 'popup' }), null);
  assert.equal(classifyRoP3Effect({ type: 'acquire' }), null);
  assert.equal(classifyRoP3Effect({ type: 'quicksavePrompt' }).host, 'quicksave');
  assert.equal(classifyRoP3Effect({ type: 'profileSave' }).host, 'profile');
  assert.equal(classifyRoP3Effect({ type: 'camera' }), null);
  assert.equal(classifyRoP3Effect(null), null);
});

test('run driver: continue loads full, restart re-inits THEN loads keep-meta', async () => {
  const order = [];
  const session = { titleOnPhase: (phase) => order.push(['phase', phase]) };
  const saves = { loadRun: ({ full }) => { order.push(['loadRun', full]); return { run: { mapId: 9 } }; } };
  const driver = createRoP3RunDriver({
    session,
    saves,
    newGame: () => order.push(['new']),
    dgReinit: () => order.push(['dgReinit']),
  });

  const cont = await driver.start('continue');
  assert.deepEqual(order, [['phase', 'exit'], ['loadRun', true]], 'continue = full record, no re-init');
  assert.equal(cont.decoded.run.mapId, 9);

  order.length = 0;
  const restart = await driver.start('restart');
  assert.deepEqual(order, [['phase', 'exit'], ['dgReinit'], ['loadRun', false], ['new']],
    'restart = dg re-init BEFORE the keep-meta load, then lw3 = the map-0 opening (initDGameData @0x4d8dc/@0x4d8ec zero _curMapNum/_mapToLoad)');
  assert.equal(restart.mode, 'restart');

  order.length = 0;
  await driver.start('new');
  assert.deepEqual(order, [['phase', 'exit'], ['new']], 'new game never touches loadRun');
});

test('run driver fails closed when an adapter is missing', async () => {
  const session = { titleOnPhase: () => {} };
  await assert.rejects(
    () => createRoP3RunDriver({ session, saves: null }).start('continue'),
    /saves adapter with loadRun\(\) required/,
  );
  await assert.rejects(
    () => createRoP3RunDriver({ session, saves: { loadRun: () => null } }).start('restart'),
    /dgReinit/,
  );
  await assert.rejects(
    () => createRoP3RunDriver({ session, saves: { loadRun: () => null } }).start('bogus'),
    /unknown mode/,
  );
});

test('gameover wait: busy until the native 0xFF free write, second free inert', () => {
  const wait = createRoP3TerminalWait('gameover');
  assert.equal(wait.busy(), true, 'loadGameOver zeroes 0x503 -> busy (0 != 0xFF)');
  assert.equal(wait.release(), true);
  assert.equal(wait.status().byte, ROP3_TERMINAL_WAITS.gameover.releasedValue);
  assert.equal(wait.busy(), false);
  assert.equal(wait.release(), false, 'a second freeGameOver is inert');
});

test('credits wait: idle until loadStaff arms it, freed only by the 0 write', () => {
  const wait = createRoP3TerminalWait('credits');
  assert.equal(wait.busy(), false, '0x5c9 zero-initialised -> idle before loadStaff');
  wait.arm();
  assert.equal(wait.busy(), true, 'loadStaff arms a non-zero active flag');
  assert.equal(wait.release(), true);
  assert.equal(wait.status().byte, 0);
  assert.equal(wait.busy(), false);
  assert.equal(wait.release(), false, 'a second freeStaff is inert');
});

test('rop3TickMovieBusy: the tickMovie spin test reads the native byte', () => {
  assert.equal(rop3TickMovieBusy('gameover', {}), true, 'absent byte reads 0 -> gameover busy');
  assert.equal(rop3TickMovieBusy('gameover', { 0x503: 0xff }), false);
  assert.equal(rop3TickMovieBusy('credits', {}), false, 'absent byte reads 0 -> credits idle');
  assert.equal(rop3TickMovieBusy('credits', { 0x5c9: 1 }), true);
  assert.throws(() => rop3TickMovieBusy('nope', {}), /unknown kind/);
});

test('gameover adapter pumps to SAVE_WAIT, releases its blocking wait, resolves the VM', () => {
  const host = makeHost();
  const adapters = createRoP3HostAdapters(host.ctx, { only: ['gameover'] });
  assert.equal(host.gameoverWait.busy(), true, 'wait armed by loadGameOver (busy)');
  assert.equal(adapters.gameover.mount({ endingId: 3 }), true);
  for (let i = 0; i < 300 && adapters.gameover.status().state !== 3; i += 1) adapters.gameover.tick(50);
  assert.equal(adapters.gameover.status().state, 3, 'save-wait reached');
  // D1/D3: state 3 mounts the collection modal; a key before it reaches step 1
  // (done) is consumed, and only the step-1 acknowledgement writes em+0x503=4.
  assert.equal(adapters.gameover.handleKey('OK'), 'inert', 'pre-done key is consumed by the save modal');
  for (let i = 0; i < 8 && adapters.gameover.status().saveDone !== true; i += 1) adapters.gameover.tick(50);
  assert.equal(adapters.gameover.status().saveDone, true, 'collection save reached step 1');
  assert.equal(adapters.gameover.handleKey('OK'), 'accepted');
  for (let i = 0; i < 5 && !adapters.gameover.status().freed; i += 1) adapters.gameover.tick(50);
  assert.equal(adapters.gameover.status().freed, true, 'freeGameOver teardown ran');
  assert.equal(host.gameoverWait.busy(), false, 'the blocking wait released on the native free');
  assert.ok(host.calls.some(([name]) => name === 'gameoverFlushEndings'), 'ending bank flushed');
  assert.ok(host.calls.some(([name]) => name === 'gameoverResolve'), 'VM released from the wait');
});

test('credits adapter frees its blocking wait through the native free condition', () => {
  const host = makeHost();
  const adapters = createRoP3HostAdapters(host.ctx, { only: ['credits'] });
  assert.equal(host.creditsWait.busy(), false, 'credits idle before loadStaff');
  host.creditsWait.arm(); // loadStaff: the active flag goes non-zero -> BLOCKING
  assert.equal(host.creditsWait.busy(), true);
  assert.equal(adapters.credits.mount(), true);
  for (let i = 0; i < 5000 && !adapters.credits.status().done; i += 1) adapters.credits.tick(50);
  assert.equal(adapters.credits.status().done, true, 'freeStaff reached');
  // S17-02: the final completion frame (899) owns its frame under the wait; release occurs on following tick
  assert.equal(host.creditsWait.busy(), true, 'blocking wait remains active during the completion frame');
  adapters.credits.tick(50);
  assert.equal(host.creditsWait.busy(), false, 'the blocking wait released on the following tick');
  assert.ok(host.calls.some(([name]) => name === 'creditsFinished'), 'creditsFinished seam reached');
});