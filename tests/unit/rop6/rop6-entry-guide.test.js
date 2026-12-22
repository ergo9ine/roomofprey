import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  createRop6EntryGuide,
  rop6HubGuideWarmSets,
  warmRop6UpcomingEntryGuide,
} from '../../../src/packs/rop6/host/entry-guide.js';
import { createRoP6GameSwitch } from '../../../src/packs/rop6/core/save.js';
import { createRoP6Net } from '../../../src/packs/rop6/core/net.js';

const TAG_SET = 478;
const TICK_COUNT = 140;
const AFTER_BY_STATE = [2, 2, 2, 3];
const LANES = [
  {
    lane: 'mainmenu', rowId: 40, switchId: 0, steps: [479, 1, 608, 1],
    pages: [479, 608], startTick: 8, goneTick: 132, draws: 181, releases: [27, 63, 123],
  },
  {
    lane: 'ingame', rowId: 1, switchId: 1, steps: [481, 1, 483, 1],
    pages: [481, 483], startTick: 8, goneTick: 127, draws: 176, releases: [27, 63, 123],
  },
  {
    lane: 'collection', rowId: 27, switchId: 25, steps: [508, 1],
    pages: [508], startTick: 9, goneTick: 67, draws: 86, releases: [27, 63],
  },
  {
    lane: 'episode', rowId: 24, switchId: 23, steps: [504, 1],
    pages: [504], startTick: 8, goneTick: 67, draws: 88, releases: [27, 63],
  },
  {
    lane: 'mission', rowId: 26, switchId: 24, steps: [506, 1, 507, 3],
    pages: [506, 507], startTick: 9, goneTick: 127, draws: 174, releases: [27, 63, 123],
  },
  {
    lane: 'costume', rowId: 28, switchId: 26, steps: [509, 1],
    pages: [509], startTick: 9, goneTick: 67, draws: 86, releases: [27, 63],
  },
];
const ENTRY_SETS = [479, 608, 481, 483, 508, 504, 506, 507, 509, TAG_SET];

/**
 * Build SET_08 tables holding the six verified entry rows.
 * The changes object can swap steps or switch ids by lane or shrink the count.
 * @param {any} [changes]
 * @returns {any}
 */
function entryTables(changes = {}) {
  const stride = 20;
  const count = changes.count ?? 41;
  const rows = new Uint8Array(stride * Math.max(count, 0));
  const view = new DataView(rows.buffer);
  for (const spec of LANES) {
    if (spec.rowId >= count) continue;
    const change = changes[spec.lane] ?? {};
    const steps = change.steps ?? spec.steps;
    const base = spec.rowId * stride;
    for (let index = 0; index < 8; index += 1) view.setInt16(base + index * 2, -1, true);
    steps.forEach((step, index) => view.setInt16(base + index * 2, step, true));
    view.setInt32(base + 0x10, change.switchId ?? spec.switchId, true);
  }
  return { sheets: { SET_08: { count, stride, rows } } };
}

/**
 * Build a real game switch and offline net pair for one entry lane.
 * The persist record captures the tutorial state seen by the save leg.
 * Task 14 requests are recorded against the tick currently painted.
 * @param {any} spec
 * @param {number} [initialState]
 * @returns {any}
 */
function entryPlay(spec, initialState = 0) {
  const gs = createRoP6GameSwitch();
  if (initialState !== 0) gs.setSwitchTutorial(spec.switchId, initialState);
  const saves = [];
  const net = createRoP6Net({
    gs,
    persist: (saveCase) => {
      saves.push({ saveCase, state: gs.getSwitchTutorial(spec.switchId) });
    },
  });
  const requests = [];
  let now = -1;
  const tutorialDone = net.tutorialDone;
  net.tutorialDone = (id) => {
    requests.push([now, id]);
    return tutorialDone(id);
  };
  return {
    gs,
    net,
    saves,
    requests,
    play: { gameSwitch: () => gs, net },
    setNow: (tick) => { now = tick; },
  };
}

/**
 * Build an art host whose entry sets are ready unless switched off.
 * Every set resolves to one shared mock sprite so paint results stay comparable.
 * @param {number[]} [readySets]
 * @returns {any}
 */
function entryArtHost(readySets = ENTRY_SETS) {
  const ready = new Set(readySets);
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
    ensureSprite: (set) => {
      calls += 1;
      return ready.has(set) ? { st: 'ready', parsed } : { st: 'loading' };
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
  host.setReady = (set, isReady) => {
    if (isReady) ready.add(set);
    else ready.delete(set);
  };
  host.calls = () => calls;
  return host;
}

/**
 * Record body blits on a host context.
 * Each entry keeps drawable size and destination geometry only.
 * @param {any} host
 * @returns {any[]}
 */
function recordEntryDraws(host) {
  const draws = [];
  host.ctx2d.drawImage = (drawable, ...rest) => {
    draws.push([drawable?.width, drawable?.height, ...rest]);
  };
  return draws;
}

/**
 * Paint one tick range through a controller.
 * Releases run before the paint on their tick and results key by tick.
 * @param {any} rig
 * @param {any} ctrl
 * @param {any} host
 * @param {number} first
 * @param {number} last
 * @param {Set<number>} [releases]
 * @returns {{paints: any, releaseResults: any}}
 */
function runEntryTicks(rig, ctrl, host, first, last, releases = new Set()) {
  const paints = [];
  const releaseResults = {};
  for (let tick = first; tick <= last; tick += 1) {
    rig.setNow(tick);
    if (releases.has(tick)) releaseResults[tick] = ctrl.release(tick);
    paints[tick] = ctrl.paint(host, tick);
  }
  return { paints, releaseResults };
}

/**
 * Require no task 14 dispatch and no save on a play rig.
 * @param {any} rig
 * @returns {void}
 */
function assertNoDispatch(rig) {
  assert.deepEqual(rig.requests, []);
  assert.deepEqual(rig.saves, []);
  assert.deepEqual(rig.net.sd.tutorialDone, []);
  assert.equal(rig.net.exchanges.filter((rec) => rec.task === 14).length, 0);
}

test('entry guide gates states 0 1 and 3 and skips seen state 2 across lanes', () => {
  for (const spec of LANES) {
    for (const state of [0, 1, 2, 3]) {
      const rig = entryPlay(spec, state);
      assert.equal(rig.gs.getSwitchTutorial(spec.switchId), state);
      const ctrl = createRop6EntryGuide(entryTables(), rig.play, spec.lane);
      assert.equal(ctrl === null, state === 2);
      assert.equal(rig.gs.getSwitchTutorial(spec.switchId), state);
      assertNoDispatch(rig);
    }
  }
});

test('entry guide refuses invalid switch readers and wrong lanes', () => {
  const spec = LANES[0];
  const valid = entryPlay(spec, 0);
  const invalidPlays = [
    null,
    undefined,
    {},
    { net: valid.net },
    { gameSwitch: () => null, net: valid.net },
    { gameSwitch: () => ({}), net: valid.net },
    { gameSwitch: () => ({ getSwitchTutorial: () => -1 }), net: valid.net },
    { gameSwitch: () => ({ getSwitchTutorial: () => 4 }), net: valid.net },
    { gameSwitch: () => ({ getSwitchTutorial: () => '0' }), net: valid.net },
    { gameSwitch: () => ({ getSwitchTutorial: () => null }), net: valid.net },
    { gameSwitch: () => ({ getSwitchTutorial: () => 2 }), net: valid.net },
    { gameSwitch: () => { throw new Error('switch refused'); }, net: valid.net },
    {
      gameSwitch: () => ({
        getSwitchTutorial: () => { throw new Error('reader refused'); },
      }),
      net: valid.net,
    },
  ];
  for (const play of invalidPlays) {
    assert.equal(createRop6EntryGuide(entryTables(), play, spec.lane), null);
  }
  for (const lane of ['title', 'Mainmenu', 'main-menu', 'ingame ', '', null, undefined, 0]) {
    assert.equal(createRop6EntryGuide(entryTables(), valid.play, lane), null);
  }
  assert.ok(createRop6EntryGuide(entryTables(), valid.play, spec.lane));
});

test('entry guide refuses missing and wrong SET_08 rows and steps', () => {
  const invalidTables = [
    null,
    undefined,
    {},
    { sheets: {} },
    { sheets: { SET_08: null } },
    { sheets: { SET_08: { count: 28, stride: 20, rows: new Uint8Array(10) } } },
  ];
  for (const tables of invalidTables) {
    const rig = entryPlay(LANES[0], 0);
    assert.equal(createRop6EntryGuide(tables, rig.play, 'mainmenu'), null);
  }
  for (const spec of LANES) {
    const rig = entryPlay(spec, 0);
    const lane = spec.lane;
    assert.equal(
      createRop6EntryGuide(entryTables({ count: spec.rowId }), rig.play, lane), null,
    );
    assert.equal(
      createRop6EntryGuide(entryTables({ [lane]: { switchId: spec.switchId + 1 } }), rig.play, lane),
      null,
    );
    const wrongFirst = spec.steps.map((step, index) => (index === 0 ? step + 1 : step));
    const wrongTag = spec.steps.map((step, index) => (index === 1 ? 2 : step));
    const last = spec.steps.length - 1;
    const wrongLastTag = spec.steps.map((step, index) => (
      index === last ? (step === 3 ? 1 : 2) : step
    ));
    const wrongSteps = [wrongFirst, wrongTag, wrongLastTag, spec.steps.slice(0, -2), [...spec.steps, 481, 1]];
    for (const steps of wrongSteps) {
      assert.equal(
        createRop6EntryGuide(entryTables({ [lane]: { steps } }), rig.play, lane), null,
      );
    }
  }
  const rig = entryPlay(LANES[0], 0);
  // Sprite 480 on row 40 and a row 0 only table both refuse the mainmenu lane.
  const wrongSecond = { mainmenu: { steps: [479, 1, 480, 1] } };
  assert.equal(createRop6EntryGuide(entryTables(wrongSecond), rig.play, 'mainmenu'), null);
  const row0Only = entryTables({ count: 40 });
  const row0View = new DataView(row0Only.sheets.SET_08.rows.buffer);
  for (let index = 0; index < 8; index += 1) row0View.setInt16(index * 2, -1, true);
  [479, 1, 480, 1].forEach((step, index) => row0View.setInt16(index * 2, step, true));
  row0View.setInt32(0x10, 0, true);
  assert.equal(createRop6EntryGuide(row0Only, rig.play, 'mainmenu'), null);
});

test('entry guide lanes start after their delays and complete once through task 14', () => {
  for (const spec of LANES) {
    for (const state of [0, 1, 3]) {
      const rig = entryPlay(spec, state);
      const ctrl = createRop6EntryGuide(entryTables(), rig.play, spec.lane);
      assert.ok(ctrl);
      const host = entryArtHost();
      const releases = new Set(spec.releases);
      const { paints, releaseResults } = runEntryTicks(rig, ctrl, host, 0, 139, releases);
      for (const tick of spec.releases) assert.equal(releaseResults[tick], true);
      for (let tick = 0; tick < spec.startTick; tick += 1) {
        assert.deepEqual(paints[tick], { ink: 0, status: 'pending' });
      }
      assert.equal(paints[spec.startTick].status, 'entering');
      assert.ok(paints[spec.startTick].ink > 0);
      assert.equal(paints[27].status, 'entering');
      assert.equal(paints[spec.startTick + 28].status, 'entering');
      assert.equal(paints[spec.startTick + 29].status, 'shown');
      assert.equal(paints[62].status, 'shown');
      assert.equal(paints[63].status, 'closing');
      assert.ok(paints[63].ink > 0);
      if (spec.pages.length === 2) {
        assert.deepEqual(paints[67], { ink: 0, status: 'pending' });
        assert.equal(ctrl.page(), 1);
        assert.equal(paints[68].status, 'entering');
        assert.ok(paints[68].ink > 0);
        assert.equal(paints[96].status, 'entering');
        assert.equal(paints[97].status, 'shown');
        assert.equal(paints[122].status, 'shown');
        assert.equal(paints[123].status, 'closing');
      }
      assert.equal(paints[spec.goneTick - 1].status, 'closing');
      assert.ok(paints[spec.goneTick - 1].ink > 0);
      assert.deepEqual(paints[spec.goneTick], { ink: 0, status: 'done' });
      assert.deepEqual(paints[139], { ink: 0, status: 'done' });
      assert.deepEqual(rig.requests, [[spec.goneTick, spec.switchId]]);
      assert.deepEqual(rig.saves, [{ saveCase: 7, state: AFTER_BY_STATE[state] === 2 ? 2 : 3 }]);
      assert.equal(rig.gs.getSwitchTutorial(spec.switchId), AFTER_BY_STATE[state]);
      assert.deepEqual(rig.net.sd.tutorialDone, [spec.switchId]);
      const task14 = rig.net.exchanges.filter((rec) => rec.task === 14);
      assert.equal(task14.length, 1);
      assert.equal(task14[0].result, 0);
      assert.equal(task14[0].params, `i=${spec.switchId}`);
    }
  }
});

test('entry guide costume tab switching starts sprite 509 at tick zero only', () => {
  const costume = LANES.find((spec) => spec.lane === 'costume');
  assert.ok(costume);
  const seenRig = entryPlay(costume, 2);
  const seenCtrl = createRop6EntryGuide(entryTables(), seenRig.play, 'costume', { costumeTab: true });
  assert.equal(seenCtrl, null);
  const rig = entryPlay(costume, 0);
  const ctrl = createRop6EntryGuide(entryTables(), rig.play, 'costume', { costumeTab: true });
  assert.ok(ctrl);
  const host = entryArtHost();
  const { paints, releaseResults } = runEntryTicks(rig, ctrl, host, 0, 67, new Set([63]));
  assert.equal(releaseResults[63], true);
  assert.equal(paints[0].status, 'entering');
  assert.ok(paints[0].ink > 0);
  assert.equal(paints[28].status, 'entering');
  assert.equal(paints[29].status, 'shown');
  assert.deepEqual(paints[67], { ink: 0, status: 'done' });
  assert.deepEqual(rig.requests, [[67, costume.switchId]]);
  const plainRig = entryPlay(costume, 0);
  const plainOptions = { costumeTab: 1 };
  const plain = createRop6EntryGuide(entryTables(), plainRig.play, 'costume', plainOptions);
  assert.ok(plain);
  assert.deepEqual(plain.paint(host, 0), { ink: 0, status: 'pending' });
  const episode = LANES.find((spec) => spec.lane === 'episode');
  assert.ok(episode);
  const episodeRig = entryPlay(episode, 0);
  const episodeOptions = { costumeTab: true };
  const episodeCtrl = createRop6EntryGuide(entryTables(), episodeRig.play, 'episode', episodeOptions);
  assert.ok(episodeCtrl);
  assert.deepEqual(episodeCtrl.paint(host, 0), { ink: 0, status: 'pending' });
  assertNoDispatch(episodeRig);
});

test('entry guide held press stays shown and age 28 release does not latch', () => {
  const heldSpec = LANES[2];
  const heldRig = entryPlay(heldSpec, 0);
  const heldCtrl = createRop6EntryGuide(entryTables(), heldRig.play, heldSpec.lane);
  assert.ok(heldCtrl);
  const heldHost = entryArtHost();
  const held = runEntryTicks(heldRig, heldCtrl, heldHost, 0, 90);
  assert.equal(held.paints[9].status, 'entering');
  assert.equal(held.paints[38].status, 'shown');
  assert.equal(held.paints[90].status, 'shown');
  assert.ok(held.paints[90].ink > 0);
  assert.equal(heldCtrl.page(), 0);
  assertNoDispatch(heldRig);
  assert.equal(heldRig.gs.getSwitchTutorial(heldSpec.switchId), 0);
  assert.equal(heldCtrl.release(91), true);
  assert.equal(heldCtrl.paint(heldHost, 91).status, 'closing');
  const heldDone = runEntryTicks(heldRig, heldCtrl, heldHost, 92, 95);
  assert.deepEqual(heldDone.paints[95], { ink: 0, status: 'done' });
  assert.deepEqual(heldRig.requests, [[95, heldSpec.switchId]]);

  const spec = LANES[0];
  const rig = entryPlay(spec, 0);
  const ctrl = createRop6EntryGuide(entryTables(), rig.play, spec.lane);
  assert.ok(ctrl);
  const host = entryArtHost();
  runEntryTicks(rig, ctrl, host, 0, 35);
  assert.equal(ctrl.release(36), true);
  assert.equal(ctrl.paint(host, 36).status, 'entering');
  assert.equal(ctrl.release(37), true);
  assert.equal(ctrl.paint(host, 37).status, 'closing');
  const rest = runEntryTicks(rig, ctrl, host, 38, 41);
  assert.equal(rest.paints[40].status, 'closing');
  assert.deepEqual(rest.paints[41], { ink: 0, status: 'pending' });
  assertNoDispatch(rig);
});

test('entry guide repeated releases after acceptance keep the done timing', () => {
  const spec = LANES[0];
  const rig = entryPlay(spec, 0);
  const ctrl = createRop6EntryGuide(entryTables(), rig.play, spec.lane);
  assert.ok(ctrl);
  const host = entryArtHost();
  const paints = [];
  for (let tick = 0; tick < 140; tick += 1) {
    rig.setNow(tick);
    if (tick === 27) {
      assert.equal(ctrl.release(27), true);
      assert.equal(ctrl.release(27), true);
    }
    if (tick === 63) assert.equal(ctrl.release(63), true);
    if (tick === 64) assert.equal(ctrl.release(64), false);
    if (tick === 65) assert.equal(ctrl.release(65), false);
    if (tick === 123) assert.equal(ctrl.release(123), true);
    if (tick === 124) assert.equal(ctrl.release(124), false);
    paints[tick] = ctrl.paint(host, tick);
  }
  assert.equal(paints[64].status, 'closing');
  assert.deepEqual(paints[67], { ink: 0, status: 'pending' });
  assert.equal(paints[68].status, 'entering');
  assert.equal(paints[131].status, 'closing');
  assert.deepEqual(paints[132], { ink: 0, status: 'done' });
  assert.equal(ctrl.release(132), false);
  assert.deepEqual(rig.requests, [[132, 0]]);
  assert.deepEqual(rig.saves, [{ saveCase: 7, state: 2 }]);
});

test('entry guide missing first page art ends unavailable without task 14', () => {
  const spec = LANES[0];
  const rig = entryPlay(spec, 0);
  const ctrl = createRop6EntryGuide(entryTables(), rig.play, spec.lane);
  assert.ok(ctrl);
  const host = entryArtHost();
  host.setReady(479, false);
  const { paints, releaseResults } = runEntryTicks(rig, ctrl, host, 0, 67, new Set([27, 63]));
  assert.equal(releaseResults[27], true);
  assert.equal(releaseResults[63], true);
  assert.deepEqual(paints[8], { ink: 0, status: 'pending' });
  assert.deepEqual(paints[67], { ink: 0, status: 'pending' });
  assert.deepEqual(ctrl.paint(host, 68), { ink: 0, status: 'unavailable' });
  host.setReady(479, true);
  assert.deepEqual(ctrl.paint(host, 69), { ink: 0, status: 'unavailable' });
  assert.equal(ctrl.release(69), false);
  assertNoDispatch(rig);
  assert.equal(rig.gs.getSwitchTutorial(0), 0);
});

test('entry guide missing second page art ends unavailable without task 14', () => {
  const spec = LANES[0];
  const rig = entryPlay(spec, 0);
  const ctrl = createRop6EntryGuide(entryTables(), rig.play, spec.lane);
  assert.ok(ctrl);
  const host = entryArtHost();
  host.setReady(608, false);
  const releases = new Set([27, 63, 123]);
  const { paints, releaseResults } = runEntryTicks(rig, ctrl, host, 0, 127, releases);
  assert.equal(releaseResults[27], true);
  assert.equal(releaseResults[63], true);
  assert.equal(releaseResults[123], true);
  assert.deepEqual(paints[67], { ink: 0, status: 'pending' });
  assert.deepEqual(paints[68], { ink: 0, status: 'pending' });
  assert.deepEqual(paints[127], { ink: 0, status: 'pending' });
  assert.deepEqual(ctrl.paint(host, 128), { ink: 0, status: 'unavailable' });
  host.setReady(608, true);
  assert.deepEqual(ctrl.paint(host, 129), { ink: 0, status: 'unavailable' });
  assert.equal(ctrl.release(129), false);
  assertNoDispatch(rig);
  assert.equal(rig.gs.getSwitchTutorial(0), 0);
});

test('entry guide same tick repaint is deterministic and backstep restarts the delay', () => {
  const spec = LANES[0];
  const rig = entryPlay(spec, 0);
  const ctrl = createRop6EntryGuide(entryTables(), rig.play, spec.lane);
  assert.ok(ctrl);
  const host = entryArtHost();
  const draws = recordEntryDraws(host);
  runEntryTicks(rig, ctrl, host, 0, 7);
  const first = ctrl.paint(host, 8);
  assert.equal(first.status, 'entering');
  assert.ok(first.ink > 0);
  assert.ok(draws.length > 0);
  const firstDraws = draws.map((draw) => [...draw]);
  draws.length = 0;
  const redrawHost = entryArtHost();
  const redrawDraws = recordEntryDraws(redrawHost);
  const redraw = ctrl.paint(redrawHost, 8);
  assert.deepEqual(redraw, first);
  assert.deepEqual(redrawDraws, firstDraws);
  assert.equal(ctrl.paint(host, 9).status, 'entering');
  runEntryTicks(rig, ctrl, host, 10, 20);
  draws.length = 0;
  assert.deepEqual(ctrl.paint(host, 8), { ink: 0, status: 'pending' });
  assert.deepEqual(draws, []);
  assert.deepEqual(ctrl.paint(host, 15), { ink: 0, status: 'pending' });
  const restarted = ctrl.paint(host, 16);
  assert.equal(restarted.status, 'entering');
  assert.ok(restarted.ink > 0);
  assert.deepEqual(draws, firstDraws);
  assertNoDispatch(rig);
  assert.equal(rig.gs.getSwitchTutorial(0), 0);
});

test('entry trace payload pins counts sets alphas tags and net dispatch', async () => {
  const { buildEntryReview } = await import('../../../tools/diff-harness/rop6_entry_review.mjs');
  assert.equal(typeof buildEntryReview, 'function');
  const payload = await buildEntryReview();
  assert.equal(payload.format, 'rop6-entry-traces-v1');
  assert.equal(payload.runs.length, 24);
  const expectedOrder = LANES.flatMap((spec) => [0, 1, 2, 3].map((state) => [spec.lane, state]));
  assert.deepEqual(payload.runs.map((run) => [run.lane, run.state]), expectedOrder);
  let drawTotal = 0;
  let requestTotal = 0;
  for (const run of payload.runs) {
    const spec = LANES.find((candidate) => candidate.lane === run.lane);
    assert.ok(spec);
    const shown = run.state !== 2;
    assert.equal(run.paints.length, TICK_COUNT);
    const draws = run.paints.flat();
    drawTotal += draws.length;
    requestTotal += run.requests.length;
    assert.equal(draws.length, shown ? spec.draws : 0);
    assert.deepEqual(run.requests, shown ? [[spec.goneTick, spec.switchId]] : []);
    assert.deepEqual(run.saveCases, shown ? [7] : []);
    assert.equal(run.after, AFTER_BY_STATE[run.state]);
    const allowed = new Set([...spec.pages, TAG_SET]);
    for (const draw of draws) {
      assert.equal(draw.length, 7);
      assert.notEqual(draw[0], 480);
      assert.ok(allowed.has(draw[0]));
      assert.ok(Number.isInteger(draw[5]) && draw[5] >= 1 && draw[5] <= 255);
      assert.equal(draw[6], 'source-over');
    }
    if (!shown) {
      assert.ok(run.paints.every((frame) => frame.length === 0));
      continue;
    }
    const setsAt = (tick) => run.paints[tick].map((draw) => draw[0]);
    const alphaSetsAt = (tick) => run.paints[tick].map((draw) => [draw[0], draw[5]]);
    const firstPage = spec.pages[0];
    const lastPage = spec.pages[spec.pages.length - 1];
    const lastAlpha = lastPage === 608 ? 26 : 51;
    assert.deepEqual(setsAt(spec.startTick - 1), []);
    assert.deepEqual(alphaSetsAt(spec.startTick), [[firstPage, 26]]);
    assert.deepEqual(run.paints[spec.startTick][0].slice(1, 5), [-2, -2, 1284, 772]);
    assert.deepEqual(alphaSetsAt(spec.startTick + 9), [[firstPage, 255]]);
    assert.deepEqual(alphaSetsAt(spec.startTick + 28), [[firstPage, 255], [TAG_SET, 26]]);
    assert.deepEqual(run.paints[spec.startTick + 28][1].slice(1, 5), [1036, 0, 244, 47]);
    assert.deepEqual(alphaSetsAt(spec.startTick + 29), [[firstPage, 255], [TAG_SET, 51]]);
    assert.deepEqual(alphaSetsAt(62)[0], [firstPage, 255]);
    assert.deepEqual(setsAt(62), [firstPage, TAG_SET]);
    assert.deepEqual(alphaSetsAt(63), [[firstPage, 204], [TAG_SET, 26]]);
    assert.deepEqual(setsAt(64), [firstPage, TAG_SET]);
    assert.deepEqual(setsAt(65), [firstPage]);
    assert.deepEqual(alphaSetsAt(66), [[firstPage, 51]]);
    if (spec.pages.length === 2) {
      assert.deepEqual(run.paints[67], []);
      assert.deepEqual(alphaSetsAt(68), [[lastPage, 26]]);
      assert.deepEqual(alphaSetsAt(96), [[lastPage, 255], [TAG_SET, 26]]);
      assert.deepEqual(alphaSetsAt(97), [[lastPage, 255], [TAG_SET, 51]]);
      const secondTagY = spec.lane === 'mission' ? 721 : 0;
      assert.deepEqual(run.paints[96][1].slice(1, 5), [1036, secondTagY, 244, 47]);
      const closingAlpha = lastPage === 608 ? 230 : 204;
      assert.deepEqual(alphaSetsAt(123), [[lastPage, closingAlpha], [TAG_SET, 26]]);
      assert.deepEqual(setsAt(124), [lastPage, TAG_SET]);
      assert.deepEqual(setsAt(125), [lastPage]);
    }
    assert.deepEqual(alphaSetsAt(spec.goneTick - 1), [[lastPage, lastAlpha]]);
    assert.deepEqual(run.paints[spec.goneTick], []);
    assert.deepEqual(run.paints[139], []);
    if (spec.lane === 'mainmenu') {
      assert.ok(draws.some((draw) => draw[0] === 608));
      for (let tick = 68; tick < spec.goneTick; tick += 1) {
        for (const draw of run.paints[tick]) assert.ok(draw[0] === 608 || draw[0] === TAG_SET);
      }
    }
  }
  assert.equal(drawTotal, 2373);
  assert.equal(requestTotal, 18);
});

/**
 * Build an ingame art host with a controllable body image record.
 * Entry sprite cache records come from ensureSprite so map and ensure reads agree.
 * The body image record is shared by images.get and ensureImage.
 * The unrelatedLoading option marks the second page and tag sprites loading.
 * @param {string} [bodyState]
 * @param {any} [options]
 * @returns {any}
 */
function entryPendingBodyHost(bodyState = 'loading', options = {}) {
  const host = entryArtHost();
  const baseEnsureSprite = host.ensureSprite;
  let bodyRecord = bodyState === 'missing' ? null : { st: bodyState };
  if (options?.unrelatedLoading === true) {
    host.setReady(483, false);
    host.setReady(TAG_SET, false);
  }
  host.images = new Map();
  if (bodyRecord) host.images.set('7/0', bodyRecord);
  if (options?.unrelatedLoading === true) host.images.set('9/0', { st: 'loading' });
  host.spriteSets = new Map(ENTRY_SETS.map((set) => [set, baseEnsureSprite(set)]));
  host.ensureSprite = (set) => host.spriteSets.get(set) ?? baseEnsureSprite(set);
  host.ensureImage = () => bodyRecord;
  host.spriteSetsToParsed = () => new Map(
    [...host.spriteSets]
      .filter(([, rec]) => rec?.st === 'ready' && rec.parsed)
      .map(([set, rec]) => [set, rec.parsed]),
  );
  /**
   * Set the shared body record for the next paint.
   * Ready records gain a drawable image and missing records clear the cache entry.
   * @param {string} nextState
   * @returns {void}
   */
  host.setBodyState = (nextState) => {
    if (nextState === 'missing') {
      bodyRecord = null;
      host.images.delete('7/0');
      return;
    }
    if (!bodyRecord) bodyRecord = { st: nextState };
    else bodyRecord.st = nextState;
    if (nextState === 'ready') {
      bodyRecord.im = { w: 20, h: 20, rgba: new Uint8Array(1600) };
    } else {
      delete bodyRecord.im;
    }
    host.images.set('7/0', bodyRecord);
  };
  return host;
}

test('entry guide late pending body starts a full intro at tick 68 and tick 76', () => {
  const spec = LANES.find((entry) => entry.lane === 'ingame');
  assert.ok(spec);
  for (const readyTick of [68, 76]) {
    const rig = entryPlay(spec, 0);
    const ctrl = createRop6EntryGuide(entryTables(), rig.play, spec.lane);
    assert.ok(ctrl);
    const host = entryPendingBodyHost();
    const beforeReleases = new Set([3, 27]);
    const heldStart = Math.max(60, readyTick - 8);
    for (let tick = heldStart; tick < readyTick; tick += 1) beforeReleases.add(tick);
    const before = runEntryTicks(rig, ctrl, host, 0, readyTick - 1, beforeReleases);
    assert.equal(before.releaseResults[3], true);
    assert.equal(before.releaseResults[27], true);
    assert.deepEqual(before.paints[spec.startTick], { ink: 0, status: 'pending' });
    assert.deepEqual(before.paints[readyTick - 1], { ink: 0, status: 'pending' });
    assert.equal(ctrl.page(), 0);
    assertNoDispatch(rig);
    host.setBodyState('ready');
    const firstRelease = readyTick + 29;
    const introReleases = new Set([readyTick, readyTick + 28, firstRelease]);
    const intro = runEntryTicks(rig, ctrl, host, readyTick, firstRelease + 4, introReleases);
    assert.equal(intro.releaseResults[readyTick + 28], true);
    assert.equal(intro.paints[readyTick].status, 'entering');
    assert.ok(intro.paints[readyTick].ink > 0);
    assert.equal(intro.paints[readyTick + 28].status, 'entering');
    assert.equal(intro.paints[firstRelease].status, 'closing');
    assert.equal(intro.paints[firstRelease + 3].status, 'closing');
    assert.deepEqual(intro.paints[firstRelease + 4], { ink: 0, status: 'pending' });
    assert.equal(ctrl.page(), 1);
    const secondStart = firstRelease + 5;
    const secondRelease = secondStart + 29;
    const doneTick = secondRelease + 4;
    const rest = runEntryTicks(
      rig, ctrl, host, secondStart, doneTick, new Set([secondRelease]),
    );
    assert.equal(rest.releaseResults[secondRelease], true);
    assert.equal(rest.paints[secondStart].status, 'entering');
    assert.ok(rest.paints[secondStart].ink > 0);
    assert.equal(rest.paints[secondStart + 28].status, 'entering');
    assert.equal(rest.paints[secondRelease].status, 'closing');
    assert.equal(rest.paints[doneTick - 1].status, 'closing');
    assert.deepEqual(rest.paints[doneTick], { ink: 0, status: 'done' });
    assert.deepEqual(rig.requests, [[doneTick, spec.switchId]]);
    assert.deepEqual(rig.saves, [{ saveCase: 7, state: 2 }]);
    assert.deepEqual(rig.net.sd.tutorialDone, [spec.switchId]);
    assert.equal(rig.net.exchanges.filter((rec) => rec.task === 14).length, 1);
    assert.equal(rig.gs.getSwitchTutorial(spec.switchId), 2);
  }
});

test('entry guide pending body that never resolves ends unavailable at tick 128', () => {
  const spec = LANES.find((entry) => entry.lane === 'ingame');
  assert.ok(spec);
  const rig = entryPlay(spec, 0);
  const ctrl = createRop6EntryGuide(entryTables(), rig.play, spec.lane);
  assert.ok(ctrl);
  const host = entryPendingBodyHost();
  const { paints } = runEntryTicks(rig, ctrl, host, 0, 139, new Set([27, 63]));
  assert.deepEqual(paints[127], { ink: 0, status: 'pending' });
  assert.deepEqual(paints[128], { ink: 0, status: 'unavailable' });
  assert.deepEqual(paints[139], { ink: 0, status: 'unavailable' });
  host.setBodyState('ready');
  assert.deepEqual(ctrl.paint(host, 140), { ink: 0, status: 'unavailable' });
  assert.equal(ctrl.release(140), false);
  assertNoDispatch(rig);
  assert.equal(rig.gs.getSwitchTutorial(spec.switchId), 0);
});

test('entry guide body refused after pending still ends unavailable by tick 128', () => {
  const spec = LANES.find((entry) => entry.lane === 'ingame');
  assert.ok(spec);
  const rig = entryPlay(spec, 0);
  const ctrl = createRop6EntryGuide(entryTables(), rig.play, spec.lane);
  assert.ok(ctrl);
  const host = entryPendingBodyHost();
  const before = runEntryTicks(rig, ctrl, host, 0, 75, new Set([27]));
  assert.deepEqual(before.paints[75], { ink: 0, status: 'pending' });
  host.setBodyState('refused');
  const after = runEntryTicks(rig, ctrl, host, 76, 139);
  assert.deepEqual(after.paints[128], { ink: 0, status: 'unavailable' });
  assert.deepEqual(after.paints[139], { ink: 0, status: 'unavailable' });
  assert.equal(ctrl.page(), 0);
  assertNoDispatch(rig);
  assert.equal(rig.gs.getSwitchTutorial(spec.switchId), 0);
});

test('entry guide body without loading ends at tick 68 despite unrelated loading', () => {
  const spec = LANES.find((entry) => entry.lane === 'ingame');
  assert.ok(spec);
  const hosts = [
    entryPendingBodyHost('missing'),
    entryPendingBodyHost('refused'),
    entryPendingBodyHost('missing', { unrelatedLoading: true }),
  ];
  for (const host of hosts) {
    const rig = entryPlay(spec, 0);
    const ctrl = createRop6EntryGuide(entryTables(), rig.play, spec.lane);
    assert.ok(ctrl);
    const { paints } = runEntryTicks(rig, ctrl, host, 0, 68, new Set([27, 63]));
    assert.deepEqual(paints[67], { ink: 0, status: 'pending' });
    assert.deepEqual(paints[68], { ink: 0, status: 'unavailable' });
    assertNoDispatch(rig);
    assert.equal(rig.gs.getSwitchTutorial(spec.switchId), 0);
  }
});

/**
 * Build a recording art host with distinct fake image sets.
 * @param {any} [tables]
 * @param {any} [options]
 * @returns {any}
 */
function warmArtHost(tables = entryTables(), options = {}) {
  const spriteCalls = [];
  const imageCalls = [];
  return {
    tables: () => tables,
    spriteCalls,
    imageCalls,
    ensureSprite: (set) => {
      spriteCalls.push(set);
      if (options.throwSprite) throw new Error('sprite refused');
      return { st: 'ready', parsed: { header: { imageSetNo: 7000 + set } } };
    },
    ensureImage: (imageSetNo, index) => {
      imageCalls.push([imageSetNo, index]);
      if (options.throwImage) throw new Error('image refused');
      return { st: 'ready', im: { w: 1, h: 1, rgba: new Uint8Array(4) } };
    },
  };
}

/**
 * Require one warming call to cover exactly the given sprite sets.
 * @param {string} mode
 * @param {any} state
 * @param {any} play
 * @param {number[]} sets
 * @param {any} [tables]
 * @returns {void}
 */
function assertUpcomingWarm(mode, state, play, sets, tables) {
  const host = warmArtHost(tables);
  warmRop6UpcomingEntryGuide(mode, state, play, () => host);
  assert.deepEqual(new Set(host.spriteCalls), new Set(sets));
  const images = new Set(host.imageCalls.map((call) => call.join('/')));
  const expected = new Set(sets.map((set) => `${7000 + set}/0`));
  assert.deepEqual(images, expected);
}

test('upcoming guide warms eligible first pages only', () => {
  const mainmenu = LANES.find((spec) => spec.lane === 'mainmenu');
  const costume = LANES.find((spec) => spec.lane === 'costume');
  assert.ok(mainmenu && costume);
  const costumeHub = { hub: { screen: { kind: 'character', screen: { mode: 0 } } } };
  const costumePlay = { ingame: { menuMode: { driver: 'CharacterMenu', screen: { mode: 0 } } } };
  const costumeCases = [['mainmenu', costumeHub], ['play', costumePlay]];
  for (const guideState of [0, 1, 3]) {
    const mainRig = entryPlay(mainmenu, guideState);
    const costumeStateRig = entryPlay(costume, guideState);
    assertUpcomingWarm('screenrate', {}, mainRig.play, [mainmenu.pages[0], TAG_SET]);
    assertUpcomingWarm('screenrate', {}, mainRig.play, [mainmenu.pages[0], TAG_SET]);
    costumeCases.forEach(([mode, state]) => assertUpcomingWarm(
      mode, state, costumeStateRig.play, [costume.pages[0], TAG_SET]));
    [mainRig, costumeStateRig].forEach((rig) => assertNoDispatch(rig));
    assert.equal(mainRig.gs.getSwitchTutorial(mainmenu.switchId), guideState);
    assert.equal(costumeStateRig.gs.getSwitchTutorial(costume.switchId), guideState);
  }
  const readyRig = entryPlay(mainmenu, 0);
  const costumeRig = entryPlay(costume, 0);
  const seenMain = entryPlay(mainmenu, 2);
  const seenCostume = entryPlay(costume, 2);
  assertUpcomingWarm('screenrate', {}, seenMain.play, []);
  costumeCases.forEach(([mode, state]) => assertUpcomingWarm(mode, state, seenCostume.play, []));
  const noWarmCases = [
    ['screenrate', {}, null],
    ['title', {}, readyRig.play],
    ['mainmenu', {}, readyRig.play],
    ['play', {}, readyRig.play],
    ['screenrate', {}, readyRig.play, entryTables({ mainmenu: { switchId: 1 } })],
    ['mainmenu', costumeHub, costumeRig.play, entryTables({ costume: { steps: [508, 1] } })],
    ['mainmenu', { hub: { screen: { kind: 'other', screen: { mode: 0 } } } }, costumeRig.play],
    ['mainmenu', { hub: { screen: { kind: 'character', screen: { mode: 1 } } } }, costumeRig.play],
    ['play', { ingame: { menuMode: { driver: 'Other', screen: { mode: 0 } } } }, costumeRig.play],
    ['play', { ingame: { menuMode: { driver: 'CharacterMenu', screen: { mode: 1 } } } }, costumeRig.play],
    ['mainmenu', null, costumeRig.play],
  ];
  noWarmCases.forEach(([mode, state, play, tables]) => assertUpcomingWarm(
    mode, state, play, [], tables));
  const brokenHosts = [
    null, () => null, () => ({}), () => warmArtHost(null),
    () => { throw new Error('host refused'); },
    () => ({ tables: () => { throw new Error('tables refused'); } }),
    () => warmArtHost(entryTables(), { throwSprite: true }),
    () => warmArtHost(entryTables(), { throwImage: true }),
  ];
  brokenHosts.forEach((getArtHost) => assert.doesNotThrow(
    () => warmRop6UpcomingEntryGuide('screenrate', {}, readyRig.play, getArtHost)));
  [seenMain, seenCostume, readyRig, costumeRig].forEach((rig) => assertNoDispatch(rig));
});

test('entry guide still ensures next mainmenu page at tick 40 before it draws', () => {
  const spec = LANES.find((entry) => entry.lane === 'mainmenu');
  assert.ok(spec);
  const rig = entryPlay(spec, 0);
  const ctrl = createRop6EntryGuide(entryTables(), rig.play, spec.lane);
  assert.ok(ctrl);
  const host = entryArtHost();
  const baseEnsureSprite = host.ensureSprite;
  const draws = recordEntryDraws(host);
  let tickNow = -1, ensuredAt40 = [], drawsAt39 = [], drawsAt40 = [];
  host.ensureSprite = (set) => {
    if (tickNow === 40) ensuredAt40.push(set);
    return baseEnsureSprite(set);
  };
  for (let tick = 0; tick <= 40; tick += 1) {
    rig.setNow(tick); tickNow = tick;
    const drawStart = draws.length;
    const paint = ctrl.paint(host, tick);
    if (tick === 39) drawsAt39 = draws.slice(drawStart);
    if (tick === 40) {
      drawsAt40 = draws.slice(drawStart);
      assert.equal(paint.status, 'shown');
    }
  }
  assert.equal(ctrl.page(), 0);
  assert.ok(ensuredAt40.includes(608));
  assert.deepEqual(drawsAt40, drawsAt39);
  assertNoDispatch(rig);
});

const episodeSpec = LANES.find((spec) => spec.lane === 'episode');
const collectionSpec = LANES.find((spec) => spec.lane === 'collection');

/**
 * Build a rig for both hub states and require warm sets with no writes.
 * @param {number[]} states
 * @param {any} tables
 * @param {any} makePlay
 * @param {number[]} expected
 * @returns {void}
 */
function assertHubWarm(states, tables, makePlay, expected) {
  const rig = entryPlay(episodeSpec, states[0]);
  rig.gs.setSwitchTutorial(collectionSpec.switchId, states[1]);
  const play = makePlay ? makePlay(rig) : rig.play;
  assert.deepEqual(rop6HubGuideWarmSets(tables, play), expected);
  assert.deepEqual(
    [episodeSpec, collectionSpec].map((spec) => rig.gs.getSwitchTutorial(spec.switchId)),
    states,
  );
  assertNoDispatch(rig);
}

/**
 * Build a play factory whose reader blocks one tutorial switch.
 * @param {any} blocked
 * @param {number} blockedId
 * @returns {any}
 */
function hubWarmBlockedPlay(blocked, blockedId) {
  return (rig) => ({
    gameSwitch: () => ({
      getSwitchTutorial: (id) => {
        if (id !== blockedId) return rig.gs.getSwitchTutorial(id);
        if (blocked === 'throw') throw new Error('reader refused');
        return blocked;
      },
    }),
    net: rig.net,
  });
}

test('hub guide warm sets pin eligible states per lane and order', () => {
  assert.ok(episodeSpec && collectionSpec);
  for (const episodeState of [0, 1, 2, 3]) {
    for (const collectionState of [0, 1, 2, 3]) {
      const pages = [episodeState === 2 ? null : 504, collectionState === 2 ? null : 508].filter(Boolean);
      if (pages.length) pages.push(TAG_SET);
      assertHubWarm([episodeState, collectionState], entryTables(), null, pages);
    }
  }
});

test('hub guide warm sets isolate invalid rows and readers per lane', () => {
  const cases = [
    [entryTables({ episode: { switchId: 24 } }), [508, TAG_SET], [0, 0], null],
    [entryTables({ episode: { steps: [505, 1] } }), [508, TAG_SET], [0, 0], null],
    [entryTables({ collection: { switchId: 23 } }), [504, TAG_SET], [0, 0], null],
    [entryTables({ collection: { steps: [508, 3] } }), [504, TAG_SET], [0, 0], null],
    [entryTables({ count: 25 }), [504, TAG_SET], [0, 0], null],
    [entryTables({ count: 24 }), [], [0, 0], null],
    [null, [], [1, 3], null], [undefined, [], [1, 3], null], [{}, [], [1, 3], null],
    [{ sheets: {} }, [], [1, 3], null], [{ sheets: { SET_08: null } }, [], [1, 3], null],
    [{ sheets: { SET_08: { count: 28, stride: 20, rows: new Uint8Array(10) } } }, [], [1, 3], null],
    [entryTables(), [508, TAG_SET], [3, 1], hubWarmBlockedPlay('throw', episodeSpec.switchId)],
    [entryTables(), [504, TAG_SET], [3, 1], hubWarmBlockedPlay('throw', collectionSpec.switchId)],
    [entryTables(), [508, TAG_SET], [0, 0], hubWarmBlockedPlay(4, episodeSpec.switchId)],
    [entryTables(), [], [0, 0], () => null], [entryTables(), [], [0, 0], () => undefined],
    [entryTables(), [], [0, 0], () => ({})],
    [entryTables(), [], [0, 0], (rig) => ({ net: rig.net })],
    [entryTables(), [], [0, 0], (rig) => ({ gameSwitch: () => null, net: rig.net })],
    [entryTables(), [], [0, 0], (rig) => ({ gameSwitch: () => ({}), net: rig.net })],
    [entryTables(), [], [0, 0], (rig) => ({ gameSwitch: () => ({ getSwitchTutorial: () => 4 }), net: rig.net })],
    [entryTables(), [], [0, 0], (rig) => ({ gameSwitch: () => ({ getSwitchTutorial: () => '0' }), net: rig.net })],
    [entryTables(), [], [0, 0], (rig) => ({ gameSwitch: () => { throw new Error('switch refused'); }, net: rig.net })],
  ];
  for (const [tables, expected, states, makePlay] of cases) {
    assertHubWarm(states, tables, makePlay, expected);
  }
});
