import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  captureRop6EntryPointer,
  clearRop6EntryModal,
  hasRop6EntryModal,
  openRop6CostumeTabGuide,
  openRop6EntryModal,
  paintRop6EntryModal,
  releaseRop6EntryModal,
} from '../../../src/packs/rop6/host/entry-modal.js';
import {
  createRop6HostState,
  syncRop6FormStack,
} from '../../../src/packs/rop6/host/state.js';
import { createRoP6GameSwitch } from '../../../src/packs/rop6/core/save.js';
import { createRoP6Net } from '../../../src/packs/rop6/core/net.js';

const ENTRY_ROWS = [
  { rowId: 40, switchId: 0, steps: [479, 1, 608, 1] },
  { rowId: 1, switchId: 1, steps: [481, 1, 483, 1] },
  { rowId: 27, switchId: 25, steps: [508, 1] },
  { rowId: 24, switchId: 23, steps: [504, 1] },
  { rowId: 26, switchId: 24, steps: [506, 1, 507, 3] },
  { rowId: 28, switchId: 26, steps: [509, 1] },
];
const ENTRY_SETS = [479, 608, 481, 483, 508, 504, 506, 507, 509, 478];

/**
 * Build SET_08 tables holding the six verified entry rows.
 * @returns {any}
 */
function entryTables() {
  const stride = 20;
  const rows = new Uint8Array(stride * 41);
  const view = new DataView(rows.buffer);
  for (const row of ENTRY_ROWS) {
    const base = row.rowId * stride;
    for (let i = 0; i < 8; i += 1) view.setInt16(base + i * 2, -1, true);
    row.steps.forEach((step, index) => {
      view.setInt16(base + index * 2, step, true);
    });
    view.setInt32(base + 0x10, row.switchId, true);
  }
  return { sheets: { SET_08: { count: 41, stride, rows } } };
}

/**
 * Build a real game switch and offline net pair for one entry switch.
 * Switch reads through the play facade are counted for creation checks.
 * @param {number} switchId
 * @param {number} [initialState]
 * @returns {any}
 */
function entryPlay(switchId, initialState = 0) {
  const gs = createRoP6GameSwitch();
  if (initialState !== 0) gs.setSwitchTutorial(switchId, initialState);
  const saves = [];
  const net = createRoP6Net({
    gs,
    persist: (saveCase) => {
      saves.push({ saveCase, state: gs.getSwitchTutorial(switchId) });
    },
  });
  let reads = 0;
  const countingSwitch = {
    getSwitchTutorial: (id) => {
      reads += 1;
      return gs.getSwitchTutorial(id);
    },
  };
  return {
    gs,
    net,
    saves,
    play: { gameSwitch: () => countingSwitch, net },
    reads: () => reads,
  };
}

/**
 * Build a fake canvas recording pointer captures.
 * @returns {any}
 */
function fakeCanvas() {
  const captured = [];
  return {
    dataset: { rop6EntryGuide: '' },
    width: 1280,
    height: 768,
    captured,
    setPointerCapture: (id) => { captured.push(id); },
  };
}

/**
 * Build an art host whose entry sets are ready unless switched off.
 * @returns {any}
 */
function entryArtHost() {
  let bodyReady = true;
  let calls = 0;
  const cut = { frame: 0, dx: 0, dy: 0, link: 0, duration: 0 };
  const parsed = {
    header: { imageSetNo: 7 },
    frames: [{ parts: [{ image: 0, dx: 0, dy: 0, flip: 0, link: 0 }] }],
    spriteDatas: [0, 1, 2].map(() => ({
      cuts: Array.from({ length: 9 }, () => ({ ...cut })),
    })),
    links: [],
  };
  const ctx = {
    globalAlpha: 1,
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    save() {},
    restore() {},
    setTransform() {},
    beginPath() {},
    rect() {},
    clip() {},
    fillRect() {},
    strokeRect() {},
    drawImage() {},
  };
  const host = {
    ctx2d: ctx,
    canvas: { width: 1280, height: 768 },
    fetchForm: () => null,
    infoBytes: () => new Uint8Array(0),
    ensureSprite: () => {
      calls += 1;
      return bodyReady ? { st: 'ready', parsed } : { st: 'loading' };
    },
    ensureImage: () => ({
      st: 'ready',
      im: { w: 20, h: 20, rgba: new Uint8Array(1600) },
    }),
    images: new Map([['7/0', {
      st: 'ready',
      im: { w: 20, h: 20, rgba: new Uint8Array(1600) },
    }]]),
    imageSetOfSprite: () => 7,
    spriteSetsToParsed: () => new Map(ENTRY_SETS.map((set) => [set, parsed])),
    paintCtx: () => ctx,
  };
  host.setBodyReady = (ready) => { bodyReady = ready === true; };
  host.calls = () => calls;
  return host;
}

/**
 * Build one modal rig with a real host state and play pair.
 * @param {any} [options]
 * @returns {any}
 */
function makeRig(options = {}) {
  const lane = options.lane ?? 'mainmenu';
  const spec = ENTRY_ROWS.find((row) => row.rowId === (options.rowId ?? 40));
  const mode = options.mode ?? (lane === 'ingame' || lane === 'mission'
    ? 'play' : lane === 'episode' ? 'episode' : 'mainmenu');
  const playRig = entryPlay(spec.switchId, options.initialState ?? 0);
  const state = createRop6HostState();
  const canvas = fakeCanvas();
  const art = entryArtHost();
  const owner = options.owner ?? {};
  if ((lane === 'collection' || lane === 'costume') && options.menuMode === true) {
    state.ingame.menuMode = owner;
  } else if (lane === 'collection' || lane === 'costume') {
    state.hub.screen = owner;
  } else if (lane === 'ingame') {
    state.ingame.entryGuideToken = owner;
  } else if (lane === 'mission') {
    state.ingame.menuMode = owner;
  } else if (lane === 'episode') {
    state.hub.entryEpisodeOwner = owner;
  }
  return {
    lane,
    mode,
    spec,
    state,
    canvas,
    art,
    owner,
    nextTick: options.startTick ?? 0,
    gs: playRig.gs,
    net: playRig.net,
    saves: playRig.saves,
    play: playRig.play,
    reads: playRig.reads,
  };
}

/**
 * Open a rig guide and require success.
 * @param {any} ctx
 * @returns {void}
 */
function openRig(ctx) {
  const opened = openRop6EntryModal(
    ctx.state, ctx.canvas, entryTables(), ctx.play, ctx.lane, ctx.owner,
  );
  assert.equal(opened, true);
}

/**
 * Paint one tick for a rig.
 * @param {any} ctx
 * @param {number} tick
 * @returns {any}
 */
function paintAt(ctx, tick, mode = ctx.mode, play = ctx.play) {
  return paintRop6EntryModal(
    ctx.state, ctx.canvas, ctx.art, tick, mode, play,
  );
}

/**
 * Paint ticks in order with scheduled actions before each paint.
 * @param {any} ctx
 * @param {number} last
 * @param {any} [events]
 * @returns {any}
 */
function runTicks(ctx, last, events = {}) {
  let painted = null;
  while (ctx.nextTick <= last) {
    const tick = ctx.nextTick;
    for (const action of events[tick] ?? []) action(tick);
    painted = paintAt(ctx, tick);
    ctx.nextTick = tick + 1;
  }
  return painted;
}

/**
 * Send one fake pointer event through the modal capture.
 * @param {any} ctx
 * @param {string} type
 * @param {number} pointerId
 * @param {number} tick
 * @returns {any}
 */
function sendPointer(ctx, type, pointerId, tick) {
  const event = {
    type,
    pointerId,
    prevented: 0,
    stopped: 0,
    preventDefault() { this.prevented += 1; },
    stopImmediatePropagation() { this.stopped += 1; },
  };
  const consumed = captureRop6EntryPointer(
    ctx.state, ctx.canvas, event, tick,
  );
  return { event, consumed };
}

/**
 * Read the form stack keys for one rig.
 * @param {any} ctx
 * @returns {string[]}
 */
function stackKeys(ctx) {
  return ctx.state.formStack.entries().map((entry) => entry.key);
}

/**
 * Test the form stack entry guide presence for one rig.
 * @param {any} ctx
 * @param {boolean} expected
 * @returns {void}
 */
function assertStack(ctx, expected) {
  assert.equal(stackKeys(ctx).includes('entry-guide'), expected);
}

test('mainmenu guide runs both pages and saves once', () => {
  const ctx = makeRig({ rowId: 40 });
  openRig(ctx);
  assert.equal(ctx.reads(), 1);
  assert.equal(hasRop6EntryModal(ctx.state), true);
  assert.equal(ctx.canvas.dataset.rop6EntryGuide, 'mainmenu:1:pending');
  assertStack(ctx, false);

  let painted = runTicks(ctx, 7);
  assert.deepEqual(painted, { ink: 0, status: 'pending' });
  painted = runTicks(ctx, 8);
  assertStack(ctx, true);
  assert.equal(painted.status, 'entering');
  assert.ok(painted.ink > 0);
  assert.equal(ctx.canvas.dataset.rop6EntryGuide, 'mainmenu:1:entering');

  const earlyDown = () => sendPointer(ctx, 'pointerdown', 1, 24);
  const earlyUp = () => sendPointer(ctx, 'pointerup', 1, 27);
  runTicks(ctx, 23);
  let sent = earlyDown();
  assert.equal(sent.consumed, true);
  assert.equal(sent.event.prevented, 1);
  assert.equal(sent.event.stopped, 1);
  assert.deepEqual(ctx.canvas.captured, [1]);
  runTicks(ctx, 27, { 27: [earlyUp] });
  assert.notEqual(ctx.canvas.dataset.rop6EntryGuide.endsWith(':closing'), true);

  const actions = {
    60: [
      () => sendPointer(ctx, 'pointerdown', 2, 60),
      () => sendPointer(ctx, 'pointerdown', 3, 60),
    ],
    61: [() => sendPointer(ctx, 'pointerdown', 4, 61)],
    63: [() => sendPointer(ctx, 'pointerup', 2, 63)],
    65: [() => sendPointer(ctx, 'pointerup', 3, 65)],
  };
  painted = runTicks(ctx, 37);
  assert.equal(painted.status, 'shown');
  assert.equal(ctx.canvas.dataset.rop6EntryGuide, 'mainmenu:1:shown');
  painted = runTicks(ctx, 63, actions);
  assert.equal(painted.status, 'closing');
  assert.equal(ctx.canvas.dataset.rop6EntryGuide, 'mainmenu:1:closing');
  painted = runTicks(ctx, 66, actions);
  assert.equal(painted.status, 'closing');
  painted = runTicks(ctx, 67);
  assert.deepEqual(painted, { ink: 0, status: 'pending' });
  assert.equal(ctx.canvas.dataset.rop6EntryGuide, 'mainmenu:2:pending');
  painted = runTicks(ctx, 68);
  assert.equal(painted.status, 'entering');
  assert.equal(ctx.canvas.dataset.rop6EntryGuide, 'mainmenu:2:entering');
  painted = runTicks(ctx, 69);
  assert.equal(painted.status, 'entering');

  painted = runTicks(ctx, 97);
  assert.equal(painted.status, 'shown');
  assert.equal(ctx.canvas.dataset.rop6EntryGuide, 'mainmenu:2:shown');
  painted = runTicks(ctx, 100, {
    100: [() => {
      const held = sendPointer(ctx, 'pointerup', 4, 100);
      assert.equal(held.consumed, true);
      assert.equal(held.event.prevented, 1);
    }],
  });
  assert.equal(painted.status, 'shown');
  painted = runTicks(ctx, 123, {
    120: [() => sendPointer(ctx, 'pointerdown', 5, 120)],
    123: [() => sendPointer(ctx, 'pointerup', 5, 123)],
  });
  assert.equal(painted.status, 'closing');
  assert.equal(ctx.canvas.dataset.rop6EntryGuide, 'mainmenu:2:closing');
  painted = runTicks(ctx, 131);
  assert.equal(painted.status, 'closing');
  painted = runTicks(ctx, 132);
  assert.deepEqual(painted, { ink: 0, status: 'done' });
  assert.equal(ctx.canvas.dataset.rop6EntryGuide, '');
  assert.equal(hasRop6EntryModal(ctx.state), false);
  assertStack(ctx, false);
  assert.deepEqual(ctx.saves, [{ saveCase: 7, state: 2 }]);
  assert.deepEqual(ctx.net.sd.tutorialDone, [0]);
  assert.equal(ctx.net.exchanges.filter((rec) => rec.task === 14).length, 1);
  assert.equal(ctx.gs.getSwitchTutorial(0), 2);

  const calls = ctx.art.calls();
  assert.deepEqual(paintAt(ctx, 133), { ink: 0, status: 'unavailable' });
  assert.equal(ctx.art.calls(), calls);
  const late = sendPointer(ctx, 'pointerdown', 9, 135);
  assert.equal(late.consumed, false);
  assert.equal(late.event.prevented, 0);
});

test('seen collection guide never creates or paints art', () => {
  const ctx = makeRig({ lane: 'collection', rowId: 27, initialState: 2 });
  const opened = openRop6EntryModal(
    ctx.state, ctx.canvas, entryTables(), ctx.play, 'collection', ctx.owner,
  );
  assert.equal(opened, false);
  assert.equal(ctx.reads(), 1);
  assert.equal(hasRop6EntryModal(ctx.state), false);
  assert.equal(ctx.canvas.dataset.rop6EntryGuide, '');
  assertStack(ctx, false);
  assert.deepEqual(paintAt(ctx, 0), { ink: 0, status: 'unavailable' });
  assert.equal(ctx.art.calls(), 0);
  const again = openRop6EntryModal(
    ctx.state, ctx.canvas, entryTables(), ctx.play, 'collection', ctx.owner,
  );
  assert.equal(again, false);
  assert.equal(ctx.reads(), 1);
});

test('state three ingame guide shows in play mode', () => {
  const ctx = makeRig({
    lane: 'ingame', rowId: 1, mode: 'play', initialState: 3,
  });
  openRig(ctx);
  assert.equal(runTicks(ctx, 7).status, 'pending');
  const painted = runTicks(ctx, 8);
  assert.equal(painted.status, 'entering');
  assert.ok(painted.ink > 0);
  assert.equal(ctx.canvas.dataset.rop6EntryGuide, 'ingame:1:entering');
});

test('ingame guide closes page two on the native timeline', () => {
  const ctx = makeRig({ lane: 'ingame', rowId: 1, mode: 'play' });
  openRig(ctx);
  let painted = runTicks(ctx, 63, {
    60: [() => sendPointer(ctx, 'pointerdown', 1, 60)],
    63: [() => sendPointer(ctx, 'pointerup', 1, 63)],
  });
  assert.equal(painted.status, 'closing');
  assert.equal(ctx.canvas.dataset.rop6EntryGuide, 'ingame:1:closing');
  assert.equal(runTicks(ctx, 66).status, 'closing');
  painted = runTicks(ctx, 67);
  assert.deepEqual(painted, { ink: 0, status: 'pending' });
  assert.equal(ctx.canvas.dataset.rop6EntryGuide, 'ingame:2:pending');
  assert.equal(runTicks(ctx, 68).status, 'entering');
  assert.equal(runTicks(ctx, 97).status, 'shown');
  painted = runTicks(ctx, 123, {
    120: [() => sendPointer(ctx, 'pointerdown', 2, 120)],
    123: [() => sendPointer(ctx, 'pointerup', 2, 123)],
  });
  assert.equal(painted.status, 'closing');
  assert.equal(ctx.canvas.dataset.rop6EntryGuide, 'ingame:2:closing');
  assert.equal(runTicks(ctx, 126).status, 'closing');
  assert.deepEqual(runTicks(ctx, 127), { ink: 0, status: 'done' });
  assert.equal(ctx.canvas.dataset.rop6EntryGuide, '');
  assert.deepEqual(ctx.saves, [{ saveCase: 7, state: 2 }]);
  assert.deepEqual(ctx.net.sd.tutorialDone, [1]);
});

test('episode guide runs the native timeline and skips seen state', () => {
  const ctx = makeRig({ lane: 'episode', rowId: 24, mode: 'episode' });
  openRig(ctx);
  assert.equal(runTicks(ctx, 7).status, 'pending');
  assert.equal(runTicks(ctx, 8).status, 'entering');
  assert.equal(ctx.canvas.dataset.rop6EntryGuide, 'episode:1:entering');
  let painted = runTicks(ctx, 36, {
    24: [() => sendPointer(ctx, 'pointerdown', 1, 24)],
    27: [() => sendPointer(ctx, 'pointerup', 1, 27)],
  });
  assert.equal(painted.status, 'entering');
  painted = runTicks(ctx, 63, {
    60: [() => sendPointer(ctx, 'pointerdown', 1, 60)],
    63: [() => sendPointer(ctx, 'pointerup', 1, 63)],
  });
  assert.equal(painted.status, 'closing');
  assert.equal(ctx.canvas.dataset.rop6EntryGuide, 'episode:1:closing');
  assert.equal(runTicks(ctx, 66).status, 'closing');
  assert.deepEqual(runTicks(ctx, 67), { ink: 0, status: 'done' });
  assert.equal(ctx.canvas.dataset.rop6EntryGuide, '');
  assert.deepEqual(ctx.saves, [{ saveCase: 7, state: 2 }]);
  assert.deepEqual(ctx.net.sd.tutorialDone, [23]);

  const seen = makeRig({
    lane: 'episode', rowId: 24, mode: 'episode', initialState: 2,
  });
  const opened = openRop6EntryModal(
    seen.state, seen.canvas, entryTables(), seen.play, 'episode', seen.owner,
  );
  assert.equal(opened, false);
  assert.equal(seen.canvas.dataset.rop6EntryGuide, '');
  assert.equal(hasRop6EntryModal(seen.state), false);

  const replaced = makeRig({ lane: 'episode', rowId: 24, mode: 'episode' });
  openRig(replaced);
  runTicks(replaced, 8);
  replaced.state.hub.entryEpisodeOwner = {};
  assert.deepEqual(paintAt(replaced, 9), { ink: 0, status: 'unavailable' });
  assert.equal(hasRop6EntryModal(replaced.state), false);
});

test('mission guide runs both pages and preserves pause stack', () => {
  const ctx = makeRig({ lane: 'mission', rowId: 26, mode: 'play' });
  openRig(ctx);
  syncRop6FormStack(ctx.state.formStack, 'pause-mode', true, { modal: true });
  assert.equal(runTicks(ctx, 8).status, 'pending');
  assert.deepEqual(stackKeys(ctx), ['pause-mode', 'entry-guide']);
  assert.equal(runTicks(ctx, 9).status, 'entering');
  assert.equal(ctx.canvas.dataset.rop6EntryGuide, 'mission:1:entering');
  let painted = runTicks(ctx, 36, {
    24: [() => sendPointer(ctx, 'pointerdown', 1, 24)],
    27: [() => sendPointer(ctx, 'pointerup', 1, 27)],
  });
  assert.equal(painted.status, 'entering');
  assert.equal(runTicks(ctx, 38).status, 'shown');
  painted = runTicks(ctx, 63, {
    60: [() => sendPointer(ctx, 'pointerdown', 1, 60)],
    63: [() => sendPointer(ctx, 'pointerup', 1, 63)],
  });
  assert.equal(painted.status, 'closing');
  assert.equal(runTicks(ctx, 66).status, 'closing');
  painted = runTicks(ctx, 67);
  assert.deepEqual(painted, { ink: 0, status: 'pending' });
  assert.equal(ctx.canvas.dataset.rop6EntryGuide, 'mission:2:pending');
  assert.equal(runTicks(ctx, 68).status, 'entering');
  assert.equal(runTicks(ctx, 97).status, 'shown');
  painted = runTicks(ctx, 123, {
    120: [() => sendPointer(ctx, 'pointerdown', 2, 120)],
    123: [() => sendPointer(ctx, 'pointerup', 2, 123)],
  });
  assert.equal(painted.status, 'closing');
  assert.equal(ctx.canvas.dataset.rop6EntryGuide, 'mission:2:closing');
  assert.equal(runTicks(ctx, 126).status, 'closing');
  assert.deepEqual(runTicks(ctx, 127), { ink: 0, status: 'done' });
  assert.deepEqual(stackKeys(ctx), ['pause-mode']);
  assert.deepEqual(ctx.saves, [{ saveCase: 7, state: 2 }]);
  assert.deepEqual(ctx.net.sd.tutorialDone, [24]);

  const replaced = makeRig({ lane: 'mission', rowId: 26, mode: 'play' });
  openRig(replaced);
  runTicks(replaced, 9);
  replaced.state.ingame.menuMode = {};
  assert.deepEqual(paintAt(replaced, 10), { ink: 0, status: 'unavailable' });
  assert.equal(hasRop6EntryModal(replaced.state), false);
});

test('costume guide runs initial and tab switch timelines', () => {
  const initial = makeRig({ lane: 'costume', rowId: 28, mode: 'mainmenu' });
  openRig(initial);
  assert.equal(runTicks(initial, 8).status, 'pending');
  assert.equal(runTicks(initial, 9).status, 'entering');
  assert.equal(initial.canvas.dataset.rop6EntryGuide, 'costume:1:entering');
  assert.equal(runTicks(initial, 38).status, 'shown');
  let painted = runTicks(initial, 63, {
    60: [() => sendPointer(initial, 'pointerdown', 1, 60)],
    63: [() => sendPointer(initial, 'pointerup', 1, 63)],
  });
  assert.equal(painted.status, 'closing');
  assert.equal(runTicks(initial, 66).status, 'closing');
  assert.deepEqual(runTicks(initial, 67), { ink: 0, status: 'done' });
  assert.deepEqual(initial.saves, [{ saveCase: 7, state: 2 }]);
  assert.deepEqual(initial.net.sd.tutorialDone, [26]);

  const tab = makeRig({
    lane: 'costume', rowId: 28, mode: 'play', menuMode: true, startTick: 56,
  });
  const switched = { economy: { action: 'tab', changed: true, mode: 1 } };
  const invalidTaps = [
    null,
    { economy: { action: 'tab', changed: true, mode: 0 } },
    { economy: { action: 'tab', changed: false, mode: 1 } },
    { economy: { action: 'wear', changed: true, mode: 1 } },
  ];
  for (const tapResult of invalidTaps) {
    assert.equal(openRop6CostumeTabGuide(
      tab.state, tab.canvas, entryTables(), tab.play, tab.owner, tapResult,
    ), false);
  }
  assert.equal(openRop6CostumeTabGuide(
    tab.state, tab.canvas, entryTables(), tab.play, {}, switched,
  ), false);
  assert.equal(tab.reads(), 0);
  assert.equal(hasRop6EntryModal(tab.state), false);
  assert.equal(openRop6CostumeTabGuide(
    tab.state, tab.canvas, entryTables(), tab.play, tab.owner, switched,
  ), true);
  assert.equal(tab.reads(), 1);
  painted = runTicks(tab, 56);
  assert.equal(painted.status, 'entering');
  assert.equal(tab.canvas.dataset.rop6EntryGuide, 'costume:1:entering');
  assert.equal(openRop6CostumeTabGuide(
    tab.state, tab.canvas, entryTables(), tab.play, tab.owner, switched,
  ), true);
  assert.equal(tab.reads(), 1);
  assert.equal(runTicks(tab, 85).status, 'shown');
  painted = runTicks(tab, 93, {
    90: [() => sendPointer(tab, 'pointerdown', 1, 90)],
    93: [() => sendPointer(tab, 'pointerup', 1, 93)],
  });
  assert.equal(painted.status, 'closing');
  assert.equal(runTicks(tab, 96).status, 'closing');
  assert.deepEqual(runTicks(tab, 97), { ink: 0, status: 'done' });
  assert.deepEqual(tab.saves, [{ saveCase: 7, state: 2 }]);
  assert.deepEqual(tab.net.sd.tutorialDone, [26]);

  const seen = makeRig({
    lane: 'costume', rowId: 28, mode: 'play', menuMode: true,
    initialState: 2, startTick: 56,
  });
  const opened = openRop6CostumeTabGuide(
    seen.state, seen.canvas, entryTables(), seen.play, seen.owner,
    { economy: { action: 'tab', changed: true, mode: 1 } },
  );
  assert.equal(opened, false);
  assert.equal(seen.canvas.dataset.rop6EntryGuide, '');
  assert.equal(hasRop6EntryModal(seen.state), false);
});

test('collection release API closes once and ignores closing repeats', () => {
  const ctx = makeRig({ lane: 'collection', rowId: 27 });
  openRig(ctx);
  assert.equal(runTicks(ctx, 8).status, 'pending');
  assert.equal(runTicks(ctx, 9).status, 'entering');
  assert.equal(runTicks(ctx, 36).status, 'entering');
  assert.equal(releaseRop6EntryModal(ctx.state, 37), true);
  assert.equal(runTicks(ctx, 37).status, 'entering');
  assert.equal(runTicks(ctx, 38).status, 'shown');
  assert.equal(ctx.canvas.dataset.rop6EntryGuide, 'collection:1:shown');
  assert.equal(releaseRop6EntryModal(ctx.state, 39), true);
  assert.equal(runTicks(ctx, 39).status, 'closing');
  assert.equal(releaseRop6EntryModal(ctx.state, 40), false);
  assert.equal(runTicks(ctx, 42).status, 'closing');
  assert.deepEqual(runTicks(ctx, 43), { ink: 0, status: 'done' });
  assert.equal(hasRop6EntryModal(ctx.state), false);
  assert.equal(ctx.canvas.dataset.rop6EntryGuide, '');
  assertStack(ctx, false);
  assert.deepEqual(ctx.saves, [{ saveCase: 7, state: 2 }]);
  assert.deepEqual(ctx.net.sd.tutorialDone, [25]);
  assert.equal(releaseRop6EntryModal(ctx.state, 44), false);
});

test('pointer capture consumes orphans without dismissal', () => {
  const ctx = makeRig({ lane: 'collection', rowId: 27 });
  let sent = sendPointer(ctx, 'pointerdown', 20, 0);
  assert.equal(sent.consumed, false);
  assert.equal(sent.event.prevented, 0);
  openRig(ctx);
  runTicks(ctx, 9);

  sent = sendPointer(ctx, 'pointermove', 20, 10);
  assert.equal(sent.consumed, true);
  assert.equal(sent.event.prevented, 1);
  runTicks(ctx, 10);
  sent = sendPointer(ctx, 'pointerup', 20, 10);
  assert.equal(sent.consumed, true);
  assert.equal(sent.event.prevented, 1);
  assert.equal(runTicks(ctx, 11).status, 'entering');

  sent = sendPointer(ctx, 'pointerup', 99, 12);
  assert.equal(sent.consumed, true);
  assert.equal(sent.event.prevented, 1);
  sent = sendPointer(ctx, 'pointermove', 99, 12);
  assert.equal(sent.consumed, true);
  assert.equal(sent.event.prevented, 1);
  sent = sendPointer(ctx, 'pointercancel', 99, 12);
  assert.equal(sent.consumed, true);
  assert.equal(sent.event.prevented, 1);

  sent = sendPointer(ctx, 'pointerdown', 7, 12);
  assert.equal(sent.consumed, true);
  assert.deepEqual(ctx.canvas.captured, [7]);
  sent = sendPointer(ctx, 'pointermove', 7, 13);
  assert.equal(sent.consumed, true);
  sent = sendPointer(ctx, 'pointerup', 8, 13);
  assert.equal(sent.consumed, true);
  assert.equal(sent.event.prevented, 1);
  sent = sendPointer(ctx, 'pointercancel', 7, 14);
  assert.equal(sent.consumed, true);
  assert.equal(runTicks(ctx, 14).status, 'entering');

  sent = sendPointer(ctx, 'pointerdown', 8, 15);
  assert.equal(sent.consumed, true);
  sent = sendPointer(ctx, 'pointerdown', 8, 16);
  assert.equal(sent.consumed, true);
  assert.equal(runTicks(ctx, 17).status, 'entering');
  sent = sendPointer(ctx, 'pointerup', 8, 17);
  assert.equal(sent.consumed, true);
  assert.equal(runTicks(ctx, 18).status, 'entering');

  assert.equal(runTicks(ctx, 38).status, 'shown');
  const oracle = runTicks(ctx, 63, {
    60: [
      () => assert.equal(sendPointer(ctx, 'pointerdown', 9, 60).consumed, true),
      () => assert.equal(sendPointer(ctx, 'pointerdown', 13, 60).consumed, true),
    ],
    63: [() => assert.equal(sendPointer(ctx, 'pointerup', 9, 63).consumed, true)],
  });
  assert.equal(oracle.status, 'closing');
  assert.equal(runTicks(ctx, 66).status, 'closing');
  assert.deepEqual(runTicks(ctx, 67), { ink: 0, status: 'done' });
  assert.equal(hasRop6EntryModal(ctx.state), false);
  sent = sendPointer(ctx, 'pointerup', 13, 68);
  assert.equal(sent.consumed, true);
  assert.equal(sent.event.prevented, 1);
  sent = sendPointer(ctx, 'pointerdown', 13, 69);
  assert.equal(sent.consumed, false);
  assert.equal(sent.event.prevented, 0);
  sent = sendPointer(ctx, 'pointerup', 13, 70);
  assert.equal(sent.consumed, false);
  assert.equal(sent.event.prevented, 0);
});

test('unexpected mode and play clear the active guide', () => {
  const byMode = makeRig({ rowId: 40 });
  openRig(byMode);
  runTicks(byMode, 8);
  const calls = byMode.art.calls();
  assert.deepEqual(
    paintAt(byMode, 9, 'title', byMode.play),
    { ink: 0, status: 'unavailable' },
  );
  assert.equal(byMode.art.calls(), calls);
  assert.equal(hasRop6EntryModal(byMode.state), false);
  assert.equal(byMode.canvas.dataset.rop6EntryGuide, '');
  assertStack(byMode, false);
  assert.deepEqual(byMode.saves, []);

  const byPlay = makeRig({ lane: 'collection', rowId: 27 });
  openRig(byPlay);
  runTicks(byPlay, 9);
  const other = entryPlay(25, 0);
  assert.deepEqual(
    paintAt(byPlay, 10, byPlay.mode, other.play),
    { ink: 0, status: 'unavailable' },
  );
  assert.equal(hasRop6EntryModal(byPlay.state), false);
  assert.equal(byPlay.canvas.dataset.rop6EntryGuide, '');
  assertStack(byPlay, false);

  const crossMode = makeRig({ lane: 'collection', rowId: 27 });
  openRig(crossMode);
  runTicks(crossMode, 9);
  assert.deepEqual(
    paintAt(crossMode, 10, 'play', crossMode.play),
    { ink: 0, status: 'unavailable' },
  );
  assert.equal(hasRop6EntryModal(crossMode.state), false);
  assertStack(crossMode, false);
});

test('owner replacement clears mainmenu and collection guides', () => {
  const main = makeRig({ rowId: 40 });
  openRig(main);
  runTicks(main, 8);
  main.state.hub.current = {};
  assert.equal(runTicks(main, 9).status, 'entering');
  main.state.hub.current = {};
  assert.equal(hasRop6EntryModal(main.state), true);
  assert.equal(hasRop6EntryModal(main.state), true);
  assert.equal(main.canvas.dataset.rop6EntryGuide, 'mainmenu:1:entering');
  assertStack(main, true);
  assert.deepEqual(paintAt(main, 10), { ink: 0, status: 'unavailable' });
  assert.equal(hasRop6EntryModal(main.state), false);
  assert.equal(main.canvas.dataset.rop6EntryGuide, '');
  assertStack(main, false);

  const screened = makeRig({ rowId: 40 });
  openRig(screened);
  runTicks(screened, 8);
  screened.state.hub.screen = { kind: 'collection' };
  assert.deepEqual(paintAt(screened, 9), { ink: 0, status: 'unavailable' });
  assert.equal(screened.canvas.dataset.rop6EntryGuide, '');
  assertStack(screened, false);

  const hubCollection = makeRig({ lane: 'collection', rowId: 27 });
  openRig(hubCollection);
  runTicks(hubCollection, 9);
  hubCollection.state.hub.screen = { kind: 'collection' };
  assert.deepEqual(
    paintAt(hubCollection, 10),
    { ink: 0, status: 'unavailable' },
  );
  assert.equal(hubCollection.canvas.dataset.rop6EntryGuide, '');
  assertStack(hubCollection, false);

  const menuCollection = makeRig({
    lane: 'collection', rowId: 27, mode: 'play', menuMode: true,
  });
  openRig(menuCollection);
  runTicks(menuCollection, 9);
  menuCollection.state.ingame.menuMode = {};
  assert.deepEqual(
    paintAt(menuCollection, 10),
    { ink: 0, status: 'unavailable' },
  );
  assert.equal(hasRop6EntryModal(menuCollection.state), false);
  assertStack(menuCollection, false);

  const ingameMenu = makeRig({ lane: 'ingame', rowId: 1, mode: 'play' });
  openRig(ingameMenu);
  runTicks(ingameMenu, 8);
  ingameMenu.state.ingame.menu = {};
  assert.deepEqual(paintAt(ingameMenu, 9), { ink: 0, status: 'unavailable' });
  assert.equal(hasRop6EntryModal(ingameMenu.state), false);
  assertStack(ingameMenu, false);

  const ingameToken = makeRig({ lane: 'ingame', rowId: 1, mode: 'play' });
  openRig(ingameToken);
  runTicks(ingameToken, 8);
  ingameToken.state.ingame.entryGuideToken = {};
  assert.deepEqual(paintAt(ingameToken, 9), { ink: 0, status: 'unavailable' });
  assert.equal(hasRop6EntryModal(ingameToken.state), false);
  assertStack(ingameToken, false);
});

test('repeated opens keep one controller per visit', () => {
  const ctx = makeRig({ rowId: 40 });
  openRig(ctx);
  runTicks(ctx, 20);
  openRig(ctx);
  assert.equal(ctx.reads(), 1);
  assert.equal(runTicks(ctx, 37).status, 'shown');

  ctx.owner = {};
  ctx.state.hub.current = {};
  openRig(ctx);
  assert.equal(ctx.reads(), 2);
  assert.equal(ctx.canvas.dataset.rop6EntryGuide, 'mainmenu:1:pending');
  assert.equal(runTicks(ctx, 45).status, 'pending');
  assert.equal(runTicks(ctx, 46).status, 'entering');
  assert.deepEqual(ctx.saves, []);

  const otherState = createRop6HostState();
  otherState.hub.current = {};
  const opened = openRop6EntryModal(
    otherState, ctx.canvas, entryTables(), ctx.play, 'mainmenu', ctx.owner,
  );
  assert.equal(opened, true);
  assert.equal(ctx.reads(), 3);
});

test('missing art ends unavailable without a save or a retry', () => {
  const ctx = makeRig({ rowId: 40 });
  ctx.art.setBodyReady(false);
  openRig(ctx);
  assert.equal(runTicks(ctx, 67).status, 'pending');
  assert.deepEqual(runTicks(ctx, 68), { ink: 0, status: 'unavailable' });
  assert.equal(hasRop6EntryModal(ctx.state), false);
  assert.equal(ctx.canvas.dataset.rop6EntryGuide, '');
  assertStack(ctx, false);
  assert.deepEqual(ctx.saves, []);
  assert.deepEqual(ctx.net.sd.tutorialDone, []);

  const calls = ctx.art.calls();
  assert.deepEqual(paintAt(ctx, 69), { ink: 0, status: 'unavailable' });
  assert.equal(ctx.art.calls(), calls);
  const again = openRop6EntryModal(
    ctx.state, ctx.canvas, entryTables(), ctx.play, 'mainmenu', ctx.owner,
  );
  assert.equal(again, false);
  assert.equal(ctx.reads(), 1);
});

test('closing preserves parent stack entries without duplicates', () => {
  const ctx = makeRig({ lane: 'collection', rowId: 27 });
  openRig(ctx);
  assertStack(ctx, false);
  syncRop6FormStack(ctx.state.formStack, 'hub-screen', true, { modal: true });
  openRig(ctx);
  assert.deepEqual(stackKeys(ctx), ['hub-screen']);
  assert.equal(runTicks(ctx, 9).status, 'entering');
  assert.deepEqual(stackKeys(ctx), ['hub-screen', 'entry-guide']);
  syncRop6FormStack(ctx.state.formStack, 'late-parent', true, { modal: true });
  assert.equal(runTicks(ctx, 38).status, 'shown');
  assert.equal(releaseRop6EntryModal(ctx.state, 39), true);
  assert.equal(runTicks(ctx, 39).status, 'closing');
  assert.deepEqual(runTicks(ctx, 43), { ink: 0, status: 'done' });
  assert.deepEqual(stackKeys(ctx), ['hub-screen', 'late-parent']);
  clearRop6EntryModal(ctx.state, ctx.canvas);
  clearRop6EntryModal(ctx.state, ctx.canvas);
  assert.deepEqual(paintAt(ctx, 44), { ink: 0, status: 'unavailable' });
  assert.deepEqual(stackKeys(ctx), ['hub-screen', 'late-parent']);
  assert.deepEqual(ctx.saves, [{ saveCase: 7, state: 2 }]);
});

test('clear removes the guide and frees later pointer events', () => {
  const ctx = makeRig({ lane: 'ingame', rowId: 1, mode: 'play' });
  openRig(ctx);
  runTicks(ctx, 8);
  clearRop6EntryModal(ctx.state, ctx.canvas);
  assert.equal(hasRop6EntryModal(ctx.state), false);
  assert.equal(ctx.canvas.dataset.rop6EntryGuide, '');
  assertStack(ctx, false);
  const calls = ctx.art.calls();
  assert.deepEqual(paintAt(ctx, 9), { ink: 0, status: 'unavailable' });
  assert.equal(ctx.art.calls(), calls);
  const sent = sendPointer(ctx, 'pointerdown', 3, 10);
  assert.equal(sent.consumed, false);
  assert.equal(sent.event.prevented, 0);
  assert.equal(sent.event.stopped, 0);
  assert.deepEqual(ctx.saves, []);
});
